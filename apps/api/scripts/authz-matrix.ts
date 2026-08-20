// 权限矩阵导出(节点 7 验收)。
//
// 为什么不用正则扫源码:装饰器可写在类上也可写在方法上,还会被 getAllAndMerge 合并,
// 正则一定漏。这里直接读**装饰器写进去的 Reflect 元数据** —— 与运行时守卫读的是同一份。
//
// 为什么不 NestFactory.create:tsx/esbuild 不产 `emitDecoratorMetadata`,DI 会拿到 undefined
// 而崩(见记忆 local-e2e-prereqs)。本脚本只读元数据、从不实例化控制器,因此不需要 DI,
// 在 tsx 下即可运行。
//
// 输出:markdown(默认)或 JSON(--json)。
// 用法:cd apps/api && npx tsx scripts/authz-matrix.ts [--json] [--out <file>]
import 'reflect-metadata';
import * as fs from 'node:fs';
import { AppModule } from '../src/app.module';
import {
  PLATFORM_ROLES_KEY,
  TENANT_ROLES_KEY,
  RESELLER_ROLES_KEY,
  REQUIRE_MODULE_KEY,
} from '../src/common/decorators';

export interface RouteRow {
  method: string;
  path: string;
  controller: string;
  handler: string;
  guards: string[];
  platformRoles: string[];
  tenantRoles: string[];
  resellerRoles: string[];
  modules: string[];
  audience: 'public' | 'customer' | 'authed' | 'tenant' | 'reseller' | 'platform';
}

// 租户角色分级(OWNER>ADMIN>EDITOR>VIEWER),装饰器写的是**最低**要求。
const TENANT_RANK: Record<string, number> = {
  VIEWER: 1,
  EDITOR: 2,
  ADMIN: 3,
  OWNER: 4,
};

const METHOD_NAMES = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'ALL', 'OPTIONS', 'HEAD', 'SEARCH'];

function expandTenantRoles(required: string[]): string[] {
  if (!required.length) return [];
  const min = Math.min(...required.map((r) => TENANT_RANK[r] ?? 99));
  return Object.entries(TENANT_RANK)
    .filter(([, rank]) => rank >= min)
    .sort((a, b) => a[1] - b[1])
    .map(([role]) => role);
}

// 递归收集模块树上的全部控制器类(imports 可能是 Module 类,也可能是动态模块对象)。
function collectControllers(
  moduleClass: unknown,
  seen = new Set<unknown>(),
  out: Function[] = [],
): Function[] {
  if (!moduleClass || seen.has(moduleClass)) return out;
  seen.add(moduleClass);

  const target: any =
    typeof moduleClass === 'object' && moduleClass !== null && 'module' in (moduleClass as any)
      ? (moduleClass as any).module
      : moduleClass;
  if (!target || seen.has(target)) {
    if (target && target !== moduleClass) seen.add(target);
  }

  const controllers: Function[] = Reflect.getMetadata('controllers', target) ?? [];
  for (const c of controllers) if (!out.includes(c)) out.push(c);

  const imports: unknown[] = Reflect.getMetadata('imports', target) ?? [];
  for (const imp of imports) collectControllers(imp, seen, out);

  return out;
}

// 与 Reflector.getAllAndOverride 同语义:方法级优先,否则类级。
function getAllAndOverride<T>(key: string, fn: Function, ctor: Function): T | undefined {
  const onMethod = Reflect.getMetadata(key, fn);
  if (onMethod !== undefined) return onMethod as T;
  return Reflect.getMetadata(key, ctor) as T | undefined;
}

// 与 Reflector.getAllAndMerge 同语义:两级合并去重。
function getAllAndMerge(key: string, fn: Function, ctor: Function): string[] {
  const a: string[] = Reflect.getMetadata(key, fn) ?? [];
  const b: string[] = Reflect.getMetadata(key, ctor) ?? [];
  return [...new Set([...b, ...a])];
}

export function buildMatrix(): RouteRow[] {
  const controllers = collectControllers(AppModule);
  const rows: RouteRow[] = [];

  for (const ctor of controllers) {
    const controllerPath: string = Reflect.getMetadata('path', ctor) ?? '';
    const classGuards: any[] = Reflect.getMetadata('__guards__', ctor) ?? [];
    const proto = ctor.prototype;
    if (!proto) continue;

    for (const name of Object.getOwnPropertyNames(proto)) {
      if (name === 'constructor') continue;
      const fn = proto[name];
      if (typeof fn !== 'function') continue;

      const methodPath = Reflect.getMetadata('path', fn);
      const requestMethod = Reflect.getMetadata('method', fn);
      if (methodPath === undefined || requestMethod === undefined) continue;

      const methodGuards: any[] = Reflect.getMetadata('__guards__', fn) ?? [];
      const guards = [...classGuards, ...methodGuards].map(
        (g: any) => g?.name ?? g?.constructor?.name ?? String(g),
      );

      const platformRoles = getAllAndOverride<string[]>(PLATFORM_ROLES_KEY, fn, ctor) ?? [];
      const tenantRoles = getAllAndOverride<string[]>(TENANT_ROLES_KEY, fn, ctor) ?? [];
      const resellerRoles = getAllAndOverride<string[]>(RESELLER_ROLES_KEY, fn, ctor) ?? [];
      const modules = getAllAndMerge(REQUIRE_MODULE_KEY, fn, ctor);

      const full = `/${[controllerPath, methodPath]
        .filter((p) => p !== undefined && p !== '' && p !== '/')
        .join('/')}`.replace(/\/+/g, '/');

      let audience: RouteRow['audience'] = 'public';
      if (guards.includes('PlatformRoleGuard')) audience = 'platform';
      else if (guards.includes('ResellerRoleGuard')) audience = 'reseller';
      else if (guards.includes('TenantRoleGuard')) audience = 'tenant';
      else if (guards.includes('CustomerAuthGuard')) audience = 'customer';
      else if (guards.includes('JwtAuthGuard')) audience = 'authed';

      rows.push({
        method: METHOD_NAMES[requestMethod] ?? String(requestMethod),
        path: full,
        controller: ctor.name,
        handler: name,
        guards,
        platformRoles,
        tenantRoles: expandTenantRoles(tenantRoles),
        resellerRoles,
        modules,
        audience,
      });
    }
  }

  rows.sort((a, b) =>
    a.path === b.path ? a.method.localeCompare(b.method) : a.path.localeCompare(b.path),
  );
  return rows;
}

function renderMarkdown(rows: RouteRow[]): string {
  const byAudience = new Map<string, RouteRow[]>();
  for (const r of rows) {
    const list = byAudience.get(r.audience) ?? [];
    list.push(r);
    byAudience.set(r.audience, list);
  }

  const ORDER = ['public', 'customer', 'authed', 'tenant', 'reseller', 'platform'];
  const TITLE: Record<string, string> = {
    public: '公开(无认证守卫;租户由 Host / X-Tenant-Slug 解析)',
    customer: '买家门户(第三身份;CustomerAuthGuard)',
    authed: '仅需登录(未绑角色)',
    tenant: '租户后台(JwtAuthGuard + TenantRoleGuard)',
    reseller: '渠道后台(ResellerRoleGuard)',
    platform: '平台后台(PlatformRoleGuard)',
  };

  const lines: string[] = [];
  lines.push('# 权限矩阵(自动生成,勿手改)');
  lines.push('');
  lines.push('> 由 `apps/api/scripts/authz-matrix.ts` 读**装饰器元数据**导出 —— 与运行时守卫读的是同一份,');
  lines.push('> 不是手写清单。改了守卫/角色装饰器后重跑刷新:');
  lines.push('> `cd apps/api && npx tsx scripts/authz-matrix.ts --out ../../docs/operations/authz-matrix.md`');
  lines.push('>');
  lines.push('> 「允许角色」对租户后台已按层级展开(OWNER>ADMIN>EDITOR>VIEWER,装饰器写的是最低要求)。');
  lines.push('> 模块门控:站点未启用该模块时,后台 403 / 公开前台 404。');
  lines.push('>');
  lines.push('> 矩阵与真实响应的一致性由 `apps/api/test/authz-matrix.e2e.ts` 断言(每类角色实打实发请求)。');
  lines.push('');
  lines.push(`共 ${rows.length} 条路由。`);
  lines.push('');
  lines.push('## 元数据看不见的门控(人工维护)');
  lines.push('');
  lines.push('- `GET /metrics`:装饰器上无守卫,实际由 handler 内的 `METRICS_TOKEN` 门控 ——');
  lines.push('  **不设该环境变量则完全公开**。生产必须设置,否则请求量/状态码分布对外可见。');
  lines.push('- 公开 `/site/**` 的租户作用域来自中间件解析的 Host / `X-Tenant-Slug`,不信任请求体;');
  lines.push('  租户 SUSPENDED / CANCELLED 时这些端点一律 403。');
  lines.push('- 租户后台角色是**分级**的:守卫比较 membership 角色的 rank ≥ 装饰器要求的最低 rank,');
  lines.push('  且 token 携带的 membership 必须命中当前解析出的 tenantId(跨租户的核心防线)。');
  lines.push('');

  for (const audience of ORDER) {
    const list = byAudience.get(audience);
    if (!list?.length) continue;
    lines.push(`## ${TITLE[audience] ?? audience}(${list.length})`);
    lines.push('');
    lines.push('| 方法 | 路径 | 允许角色 | 模块门控 | 控制器 |');
    lines.push('| --- | --- | --- | --- | --- |');
    for (const r of list) {
      const roles =
        [...r.platformRoles, ...r.tenantRoles, ...r.resellerRoles].join(' / ') ||
        (audience === 'public' ? '任何人' : '任何已认证身份');
      lines.push(
        `| ${r.method} | \`${r.path}\` | ${roles} | ${r.modules.join(', ') || '—'} | ${r.controller} |`,
      );
    }
    lines.push('');
  }

  return lines.join('\n');
}

function main(): void {
  const rows = buildMatrix();
  const asJson = process.argv.includes('--json');
  const outIdx = process.argv.indexOf('--out');
  const outFile = outIdx >= 0 ? process.argv[outIdx + 1] : undefined;

  const content = asJson ? JSON.stringify(rows, null, 2) + '\n' : renderMarkdown(rows);
  if (outFile) fs.writeFileSync(outFile, content, 'utf8');
  else process.stdout.write(content);
}

if (require.main === module) main();
