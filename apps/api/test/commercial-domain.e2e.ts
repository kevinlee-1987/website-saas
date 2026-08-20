// Commercialization node 2: custom-domain routing and SEO acceptance.
// Public behavior is exercised through HTTP. Prisma is used only to simulate
// Cloudflare's external verification callback and to clean disposable data.

import { PrismaClient } from '@prisma/client';
import { request as httpRequest } from 'node:http';

const BASE = process.env.API_BASE ?? 'http://localhost:3001';
const WEB_BASE = process.env.WEB_BASE ?? 'http://localhost:3200';
const prisma = new PrismaClient();

let passed = 0;
let failed = 0;

function check(name: string, condition: boolean, extra?: unknown): void {
  if (condition) {
    passed++;
    console.log(`  PASS  ${name}`);
    return;
  }
  failed++;
  console.log(`  FAIL  ${name}`, extra ?? '');
}

async function request(
  method: string,
  path: string,
  options: {
    token?: string;
    tenantSlug?: string;
    siteHost?: string;
    host?: string;
    origin?: string;
    requestHeaders?: string;
    body?: unknown;
  } = {},
) {
  const headers: Record<string, string> = {};
  if (options.token) headers.authorization = `Bearer ${options.token}`;
  if (options.tenantSlug) headers['x-tenant-slug'] = options.tenantSlug;
  if (options.siteHost) headers['x-site-host'] = options.siteHost;
  if (options.host) headers.host = options.host;
  if (options.origin) headers.origin = options.origin;
  if (options.requestHeaders) {
    headers['access-control-request-method'] = method === 'OPTIONS' ? 'POST' : method;
    headers['access-control-request-headers'] = options.requestHeaders;
  }
  if (options.body !== undefined) headers['content-type'] = 'application/json';
  if (options.host) {
    const base = new URL(BASE);
    const direct = await new Promise<{ status: number; text: string }>(
      (resolve, reject) => {
        const outgoing = httpRequest(
          {
            hostname: base.hostname,
            port: base.port,
            path,
            method,
            headers,
          },
          (response) => {
            let text = '';
            response.setEncoding('utf8');
            response.on('data', (chunk) => (text += chunk));
            response.on('end', () =>
              resolve({ status: response.statusCode ?? 0, text }),
            );
          },
        );
        outgoing.on('error', reject);
        if (options.body !== undefined) outgoing.write(JSON.stringify(options.body));
        outgoing.end();
      },
    );
    let json: any = null;
    try {
      json = direct.text ? JSON.parse(direct.text) : null;
    } catch {
      // XML/text endpoints are asserted through `text`.
    }
    return { ...direct, json, headers: {} as Record<string, string> };
  }

  const response = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const text = await response.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    // XML/text endpoints are asserted through `text`.
  }
  return {
    status: response.status,
    json,
    text,
    headers: Object.fromEntries(response.headers.entries()),
  };
}

async function requestWeb(path: string, host: string) {
  const base = new URL(WEB_BASE);
  return new Promise<{ status: number; text: string }>((resolve, reject) => {
    const outgoing = httpRequest(
      {
        hostname: base.hostname,
        port: base.port,
        path,
        method: 'GET',
        headers: { host },
      },
      (response) => {
        let text = '';
        response.setEncoding('utf8');
        response.on('data', (chunk) => (text += chunk));
        response.on('end', () =>
          resolve({ status: response.statusCode ?? 0, text }),
        );
      },
    );
    outgoing.on('error', reject);
    outgoing.end();
  });
}

async function main(): Promise<void> {
  console.log('=== 节点 2：自定义域名 Host 路由与 SEO ===');
  const platformLogin = await request('POST', '/auth/login', {
    body: {
      email: process.env.PLATFORM_ADMIN_EMAIL ?? 'admin@yourdomain.com',
      password:
        process.env.PLATFORM_ADMIN_PASSWORD ?? 'dev-only-change-me',
    },
  });
  check('平台管理员登录', platformLogin.status === 200, platformLogin.status);
  const platformToken: string | undefined = platformLogin.json?.token;
  if (!platformToken) throw new Error('缺少平台管理员 token');

  const nonce = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const slug = `domain-${nonce}`;
  const ownerEmail = `owner-${slug}@example.test`;
  const siteName = `Commercial Domain ${nonce}`;
  const hostname = `store-${nonce}.example.test`;
  let tenantId: string | undefined;

  try {
    const created = await request('POST', '/platform/tenants', {
      token: platformToken,
      body: {
        slug,
        name: siteName,
        ownerEmail,
        ownerPassword: 'owner-password-1234',
        plan: 'pro',
      },
    });
    check('创建一次性租户', created.status === 201, created.status);
    tenantId = created.json?.id;
    if (!tenantId) throw new Error('缺少一次性 tenant id');

    const ownerLogin = await request('POST', '/auth/login', {
      body: { email: ownerEmail, password: 'owner-password-1234' },
    });
    check('租户 OWNER 登录', ownerLogin.status === 200, ownerLogin.status);
    const ownerToken: string | undefined = ownerLogin.json?.token;
    if (!ownerToken) throw new Error('缺少租户 OWNER token');

    const added = await request('POST', '/admin/domains', {
      token: ownerToken,
      tenantSlug: slug,
      body: { hostname },
    });
    check('创建待验证域名', added.status === 201, added.status);
    check('新域名未验证时为 PENDING', added.json?.status === 'PENDING', added.json?.status);

    const pending = await request('GET', '/site/runtime-config', {
      siteHost: hostname,
    });
    check('PENDING 域名不能访问公开站', pending.status === 403, pending.status);

    const pendingCors = await request('OPTIONS', '/site/quotes', {
      origin: `https://${hostname}`,
      requestHeaders: 'content-type,x-site-host',
    });
    check(
      'PENDING 域名不获得浏览器 CORS 授权',
      pendingCors.headers['access-control-allow-origin'] === undefined,
      pendingCors.headers['access-control-allow-origin'],
    );

    const pendingPrimary = await request('PATCH', '/admin/site', {
      token: ownerToken,
      tenantSlug: slug,
      body: { primaryDomain: hostname },
    });
    check('PENDING 域名不能设为 canonical', pendingPrimary.status === 400, pendingPrimary.status);

    // External-provider boundary: simulate Cloudflare reporting active.
    await prisma.domain.update({
      where: { hostname },
      data: { status: 'ACTIVE' },
    });

    const byForwardedHost = await request('GET', '/site/runtime-config', {
      siteHost: hostname,
    });
    check('Next 转发的原始 Host 能解析到租户', byForwardedHost.status === 200, byForwardedHost.status);
    check(
      '自定义域名返回自己的站点而非 demo',
      byForwardedHost.json?.site?.name === siteName,
      byForwardedHost.json?.site?.name,
    );

    const setPrimary = await request('PATCH', '/admin/site', {
      token: ownerToken,
      tenantSlug: slug,
      body: { primaryDomain: `https://${hostname}` },
    });
    check('ACTIVE 域名可设为 canonical', setPrimary.status === 200, setPrimary.status);
    check('canonical 规范化为纯 hostname', setPrimary.json?.primaryDomain === hostname);

    const activeCors = await request('OPTIONS', '/site/quotes', {
      origin: `https://${hostname}`,
      requestHeaders: 'content-type,x-site-host',
    });
    check('ACTIVE 域名的浏览器预检通过', activeCors.status === 204, activeCors.status);
    check(
      'CORS 仅回显当前已验证 Origin',
      activeCors.headers['access-control-allow-origin'] === `https://${hostname}`,
      activeCors.headers['access-control-allow-origin'],
    );

    const unverifiedPrimary = await request('PATCH', '/admin/site', {
      token: ownerToken,
      tenantSlug: slug,
      body: { primaryDomain: `unverified-${nonce}.example.test` },
    });
    check('任意未验证域名不能污染 canonical', unverifiedPrimary.status === 400, unverifiedPrimary.status);

    const byDirectHost = await request('GET', '/site/runtime-config', {
      host: hostname,
    });
    check('直接访问 API 时真实 Host 仍可解析', byDirectHost.status === 200, byDirectHost.status);
    check('真实 Host 解析结果租户正确', byDirectHost.json?.site?.name === siteName);

    const storefront = await requestWeb('/site', hostname);
    check('Next storefront 可通过自定义 Host 访问', storefront.status === 200, storefront.status);
    check(
      'Next SSR metadata 来自正确租户',
      storefront.text.includes(`<title>${siteName}</title>`),
      storefront.text.match(/<title>[^<]*<\/title>/)?.[0],
    );
    check(
      'Next SSR 输出自定义域名 canonical',
      storefront.text.includes(
        `<link rel="canonical" href="https://${hostname}/site"`,
      ),
      storefront.text.match(/<link rel="canonical"[^>]*>/)?.[0],
    );

    const robots = await request('GET', '/site/robots.txt', {
      siteHost: hostname,
    });
    check('自定义域名 robots.txt 可访问', robots.status === 200, robots.status);
    check(
      'robots.txt 中的 sitemap 使用已验证自定义域名',
      robots.text.includes(`https://${hostname}/site/sitemap.xml`),
      robots.text.slice(0, 300),
    );

    await prisma.domain.update({
      where: { hostname },
      data: { status: 'ERROR' },
    });
    const deactivated = await request('GET', '/site/runtime-config', {
      siteHost: hostname,
    });
    check('失效域名立即停止路由', deactivated.status === 403, deactivated.status);

    const inactiveCors = await request('OPTIONS', '/site/quotes', {
      origin: `https://${hostname}`,
      requestHeaders: 'content-type,x-site-host',
    });
    check(
      '失效域名立即失去浏览器 CORS 授权',
      inactiveCors.headers['access-control-allow-origin'] === undefined,
      inactiveCors.headers['access-control-allow-origin'],
    );
  } finally {
    if (tenantId) {
      await request('DELETE', `/platform/tenants/${tenantId}`, {
        token: platformToken,
      });
    }
    await prisma.$disconnect();
  }

  console.log(`\n结果: ${passed} 通过, ${failed} 失败`);
  if (failed > 0) process.exitCode = 1;
}

main().catch(async (error) => {
  console.error(error);
  await prisma.$disconnect();
  process.exit(1);
});
