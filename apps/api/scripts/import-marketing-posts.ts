// 把 docs/marketing-blog/*.md 导入营销博客所用的平台自有租户,**只建 DRAFT,绝不发布**。
// 发布仍由人在后台逐篇确认(跟客户站的规则一样:草稿访客看不到)。
//
// 按 slug 幂等:租户里已有同 slug 的文章(含回收站)一律跳过,不覆盖、不更新。
// 改了正文想重导,先在后台删掉旧草稿再跑。
//
// 用法:
//   API_BASE=http://localhost:3001 \
//   MARKETING_TENANT_SLUG=platform-blog \
//   MARKETING_OWNER_EMAIL=owner@example.com \
//   MARKETING_OWNER_PASSWORD='...' \
//   npm run marketing:import-posts   (在 apps/api 下)
import * as fs from 'node:fs';
import * as path from 'node:path';

const API_BASE = process.env.API_BASE ?? 'http://localhost:3001';
const DOCS_DIR = path.resolve(__dirname, '..', '..', '..', 'docs', 'marketing-blog');

interface Frontmatter {
  title: string;
  slug: string;
  excerpt?: string;
  author?: string;
}

interface MarketingPost extends Frontmatter {
  file: string;
  content: string;
}

interface AdminPostItem {
  id: string;
  slug: string;
  status: string;
  deletedAt?: string | null;
}

function usage(missing: string[]): never {
  console.error(`缺少必填环境变量:${missing.join(', ')}`);
  console.error('');
  console.error('用法:');
  console.error('  API_BASE=http://localhost:3001 \\');
  console.error('  MARKETING_TENANT_SLUG=<平台自有租户 slug> \\');
  console.error('  MARKETING_OWNER_EMAIL=<该租户 OWNER/EDITOR 邮箱> \\');
  console.error('  MARKETING_OWNER_PASSWORD=<口令> \\');
  console.error('  npm run marketing:import-posts');
  process.exit(1);
}

function requireEnv(): { slug: string; email: string; password: string } {
  const names = ['MARKETING_TENANT_SLUG', 'MARKETING_OWNER_EMAIL', 'MARKETING_OWNER_PASSWORD'];
  const missing = names.filter((n) => !process.env[n]?.trim());
  if (missing.length) usage(missing);
  return {
    slug: process.env.MARKETING_TENANT_SLUG!.trim(),
    email: process.env.MARKETING_OWNER_EMAIL!.trim(),
    password: process.env.MARKETING_OWNER_PASSWORD!,
  };
}

// 只支持文章头部用到的扁平 `key: value` frontmatter;值可带成对的单/双引号。
function parseFrontmatter(raw: string, file: string): { meta: Frontmatter; body: string } {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(raw);
  if (!m) throw new Error(`${file}: 缺少 frontmatter(--- 包围的头部)`);
  const fields: Record<string, string> = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line);
    if (!kv) continue;
    let value = kv[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    fields[kv[1]] = value;
  }
  if (!fields.title) throw new Error(`${file}: frontmatter 缺 title`);
  if (!/^[a-z0-9-]{1,80}$/.test(fields.slug ?? '')) {
    throw new Error(`${file}: slug 非法(仅小写字母、数字、连字符,<=80):${fields.slug}`);
  }
  return {
    meta: {
      title: fields.title,
      slug: fields.slug,
      excerpt: fields.excerpt || undefined,
      author: fields.author || undefined,
    },
    body: m[2].trim(),
  };
}

function loadPosts(): MarketingPost[] {
  if (!fs.existsSync(DOCS_DIR)) throw new Error(`目录不存在:${DOCS_DIR}`);
  return fs
    .readdirSync(DOCS_DIR)
    .filter((f) => f.endsWith('.md'))
    .sort()
    .map((file) => {
      const raw = fs.readFileSync(path.join(DOCS_DIR, file), 'utf8');
      const { meta, body } = parseFrontmatter(raw, file);
      return { ...meta, file, content: body };
    });
}

async function req(
  method: string,
  route: string,
  opts: { token?: string; slug?: string; body?: unknown } = {},
): Promise<{ status: number; json: any }> {
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers['content-type'] = 'application/json';
  if (opts.token) headers['authorization'] = `Bearer ${opts.token}`;
  if (opts.slug) headers['x-tenant-slug'] = opts.slug;
  const res = await fetch(`${API_BASE}${route}`, {
    method,
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  let json: any = null;
  try {
    json = await res.json();
  } catch {
    /* no body */
  }
  return { status: res.status, json };
}

async function login(email: string, password: string): Promise<string> {
  const r = await req('POST', '/auth/login', { body: { email, password } });
  if (r.status !== 200) throw new Error(`登录失败(${r.status}):${JSON.stringify(r.json)}`);
  if (r.json?.mfaRequired) throw new Error('该账号开启了 MFA,本脚本不支持;请用未开 MFA 的编辑账号导入');
  if (!r.json?.token) throw new Error('登录响应缺少 token');
  return r.json.token as string;
}

// 列出租户内全部文章 slug(含回收站):回收站里同 slug 的文章仍占用唯一约束,建了会 409。
async function existingSlugs(token: string, slug: string): Promise<Map<string, AdminPostItem>> {
  const found = new Map<string, AdminPostItem>();
  for (const deleted of [false, true]) {
    let page = 1;
    for (;;) {
      const q = `?page=${page}&pageSize=100${deleted ? '&deleted=true' : ''}`;
      const r = await req('GET', `/admin/posts${q}`, { token, slug });
      if (r.status !== 200) throw new Error(`列文章失败(${r.status}):${JSON.stringify(r.json)}`);
      const items: AdminPostItem[] = r.json?.items ?? [];
      for (const it of items) found.set(it.slug, it);
      const total: number = r.json?.total ?? items.length;
      if (items.length === 0 || page * 100 >= total) break;
      page += 1;
    }
  }
  return found;
}

async function main() {
  const env = requireEnv();
  const posts = loadPosts();
  if (posts.length === 0) {
    console.log(`未找到文章:${DOCS_DIR}`);
    return;
  }
  console.log(`读到 ${posts.length} 篇文章(${DOCS_DIR})`);

  const token = await login(env.email, env.password);
  const existing = await existingSlugs(token, env.slug);

  let created = 0;
  let skipped = 0;
  let failed = 0;
  for (const post of posts) {
    const hit = existing.get(post.slug);
    if (hit) {
      skipped += 1;
      console.log(`  跳过  ${post.slug}  已存在(${hit.status}${hit.deletedAt ? ',在回收站' : ''})  ← ${post.file}`);
      continue;
    }
    const r = await req('POST', '/admin/posts', {
      token,
      slug: env.slug,
      body: {
        title: post.title,
        slug: post.slug,
        excerpt: post.excerpt,
        author: post.author,
        content: post.content,
      },
    });
    if (r.status === 201 && r.json?.status === 'DRAFT') {
      created += 1;
      console.log(`  新建  ${post.slug}  DRAFT  id=${r.json.id}  ← ${post.file}`);
    } else {
      failed += 1;
      console.log(`  失败  ${post.slug}  ${r.status}  ${JSON.stringify(r.json)}`);
    }
  }

  console.log('');
  console.log(`完成:新建 ${created} 篇草稿,跳过 ${skipped} 篇,失败 ${failed} 篇。`);
  console.log('草稿不会自动发布;到后台逐篇检查后再发布。');
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
