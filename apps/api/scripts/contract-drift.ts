// 契约漂移检测。
//
// `contracts/` 是前后端共享的单一事实来源。API 侧的类型已改为从 contracts/dist 再导出
// (见 common/contract.types.ts),但**类型不是唯一会漂的东西**:
//   - class-validator 的 DTO 类必须用 class 写(装饰器不能挂 interface),天然是一份重复;
//   - 任何人都可能"顺手"再抄一个同名 interface 到某个模块里。
// 这两种情况都会重新引入「前端按契约发、后端少认一个字段」的静默丢数据。
//
// 本脚本扫描**整个 apps/api/src**,用 TypeScript 编译器 API 取出每个 interface /
// 对象型 type alias / class 的成员名,与 contracts 里的同名类型做集合比较,报告:
//   - 契约有、API 侧缺(危险:后端不认识前端会发的字段)
//   - API 侧有、契约缺(危险:后端认了契约没承诺的字段)
//
// 曾抓到的真实问题:SiteDto 少 5 个字段(还催生了一个影子类型)、ProductVariantDto 少 image、
// CustomerJwtPayload 的 authVersion 契约没写、logoWall 区块少 heading(用户填的标题被静默丢弃)。
//
// 退出码:有漂移 = 1(已接入 API 单测,CI 会跑)。
// 用法:cd apps/api && npx tsx scripts/contract-drift.ts [--json]
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as ts from 'typescript';

const ROOT = path.resolve(__dirname, '..', '..', '..');
const CONTRACTS_DIR = path.join(ROOT, 'contracts');

// 扫描整个 API 源码树 —— 不维护白名单,新抄的副本无处可藏。
function collectApiFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist') continue;
      collectApiFiles(full, out);
    } else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.spec.ts')) {
      out.push(full);
    }
  }
  return out;
}

const MIRROR_FILES = collectApiFiles(path.join(ROOT, 'apps', 'api', 'src'));

// 有意不同名/不比较的类型:镜像里为了 class-validator 需要写成 class,
// 或语义上就该只存在于一侧。登记在这里表示"已知且有意",而不是漏。
const IGNORED_TYPES = new Set<string>([
  // 登记规则:只有"两侧本就该不同"才允许进这里,且必须写清原因。
  // class-validator 的 DTO 类与契约 interface 同名时成员集合**应当一致**,
  // 不一致是 bug,要修而不是加进来。

  // SeoMetaDto:契约里是**读**形状(带服务端分配的 id),API 侧同名 class 是**写**形状
  // (attach 时不接受 id,否则客户端可指定主键)。同名但输入/输出本就不同,有意为之。
  'SeoMetaDto',
]);

interface TypeShape {
  name: string;
  members: Set<string>;
  file: string;
}

function collectTypes(files: string[]): Map<string, TypeShape> {
  const program = ts.createProgram(files, {
    target: ts.ScriptTarget.ES2021,
    module: ts.ModuleKind.CommonJS,
    skipLibCheck: true,
    noResolve: true, // 只做语法层解析,不需要解析依赖
  });

  const out = new Map<string, TypeShape>();

  for (const file of files) {
    const sf = program.getSourceFile(file);
    if (!sf) continue;

    ts.forEachChild(sf, (node) => {
      // interface X { a: 1; b: 2 }
      if (ts.isInterfaceDeclaration(node)) {
        const members = new Set<string>();
        for (const m of node.members) {
          const n = m.name && ts.isIdentifier(m.name) ? m.name.text : undefined;
          if (n) members.add(n);
        }
        // 继承来的成员这里看不到(noResolve),所以带 heritage 的类型只比较自有成员。
        out.set(node.name.text, { name: node.name.text, members, file });
        return;
      }

      // type X = { a: 1 }  —— 只处理对象字面量形态;联合/映射类型不做成员比较。
      if (ts.isTypeAliasDeclaration(node) && ts.isTypeLiteralNode(node.type)) {
        const members = new Set<string>();
        for (const m of node.type.members) {
          const n = m.name && ts.isIdentifier(m.name) ? m.name.text : undefined;
          if (n) members.add(n);
        }
        out.set(node.name.text, { name: node.name.text, members, file });
        return;
      }

      // class X { @IsString() a!: string }  —— API 侧的 DTO 类
      if (ts.isClassDeclaration(node) && node.name) {
        const members = new Set<string>();
        for (const m of node.members) {
          if (!ts.isPropertyDeclaration(m)) continue;
          const n = m.name && ts.isIdentifier(m.name) ? m.name.text : undefined;
          if (n) members.add(n);
        }
        if (members.size) {
          out.set(node.name.text, { name: node.name.text, members, file });
        }
      }
    });
  }

  return out;
}

interface Drift {
  type: string;
  contractFile: string;
  mirrorFile: string;
  missingInMirror: string[];
  missingInContract: string[];
}

function main(): void {
  const contractFiles = fs
    .readdirSync(CONTRACTS_DIR)
    .filter((f) => f.endsWith('.contract.ts'))
    .map((f) => path.join(CONTRACTS_DIR, f));

  const contracts = collectTypes(contractFiles);
  const mirrors = collectTypes(MIRROR_FILES.filter((f) => fs.existsSync(f)));

  const drifts: Drift[] = [];
  let compared = 0;

  for (const [name, mirror] of mirrors) {
    if (IGNORED_TYPES.has(name)) continue;
    const contract = contracts.get(name);
    if (!contract) continue; // 只存在于 API 侧的类型不是"漂移"
    compared++;

    const missingInMirror = [...contract.members].filter((m) => !mirror.members.has(m));
    const missingInContract = [...mirror.members].filter((m) => !contract.members.has(m));
    if (missingInMirror.length || missingInContract.length) {
      drifts.push({
        type: name,
        contractFile: path.relative(ROOT, contract.file).replace(/\\/g, '/'),
        mirrorFile: path.relative(ROOT, mirror.file).replace(/\\/g, '/'),
        missingInMirror,
        missingInContract,
      });
    }
  }

  if (process.argv.includes('--json')) {
    process.stdout.write(JSON.stringify({ compared, drifts }, null, 2) + '\n');
  } else {
    console.log(`契约漂移检测:全量扫描 apps/api/src,比对到 ${compared} 个与契约同名的类型\n`);
    if (!drifts.length) {
      console.log('  ✅ 无漂移:API 侧要么直接再导出契约,要么与契约字段一致');
    } else {
      for (const d of drifts) {
        console.log(`  ❌ ${d.type}`);
        console.log(`     契约: ${d.contractFile}`);
        console.log(`     镜像: ${d.mirrorFile}`);
        if (d.missingInMirror.length) {
          console.log(`     镜像缺(后端不认识前端会发的字段): ${d.missingInMirror.join(', ')}`);
        }
        if (d.missingInContract.length) {
          console.log(`     契约缺(后端返回了契约没承诺的字段): ${d.missingInContract.join(', ')}`);
        }
        console.log('');
      }
      console.log(`共 ${drifts.length} 处漂移。`);
    }
  }

  process.exit(drifts.length ? 1 : 0);
}

main();
