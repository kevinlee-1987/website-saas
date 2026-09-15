const BASE = process.env.API_BASE ?? 'http://localhost:3001';

import { PrismaClient } from '@prisma/client';
// 新开账号默认赠体验额度(TRIAL_AI_CREDITS,默认 1000);本用例要的是"余额低于单张生图定价"
// 这个确定起点,所以开通后先把余额清零(充值接口只收正整数,没有扣减 API,只能走库)。
const prisma = new PrismaClient();

async function request(
  method: string,
  path: string,
  options: { token?: string; slug?: string; body?: unknown } = {},
) {
  const headers: Record<string, string> = {};
  if (options.token) headers.authorization = `Bearer ${options.token}`;
  if (options.slug) headers['x-tenant-slug'] = options.slug;
  if (options.body !== undefined) headers['content-type'] = 'application/json';
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  return { status: response.status, json: await response.json().catch(() => null) };
}

function assert(name: string, condition: boolean, detail?: unknown): void {
  if (!condition) throw new Error(`${name}: ${JSON.stringify(detail)}`);
  console.log(`PASS ${name}`);
}

async function login(email: string, password: string): Promise<string> {
  const result = await request('POST', '/auth/login', { body: { email, password } });
  assert(`login ${email}`, result.status === 200, result);
  return result.json?.token;
}

async function main() {
  const suffix = Math.random().toString(36).slice(2, 8);
  const slug = `img-credit-${suffix}`;
  const password = 'ImageCredit123!';
  const adminToken = await login(
    process.env.PLATFORM_ADMIN_EMAIL ?? 'admin@yourdomain.com',
    process.env.PLATFORM_ADMIN_PASSWORD ?? 'dev-only-change-me',
  );
  let tenantId: string | undefined;

  try {
    const created = await request('POST', '/platform/tenants', {
      token: adminToken,
      body: {
        slug,
        name: `Image credit ${slug}`,
        ownerEmail: `${slug}@example.test`,
        ownerPassword: password,
      },
    });
    assert('create low-credit tenant', created.status === 201, created);
    tenantId = created.json?.id;
    await prisma.tenant.update({ where: { id: tenantId! }, data: { aiCredits: 0 } });

    const grant = await request('POST', `/platform/tenants/${tenantId}/ai-credits`, {
      token: adminToken,
      body: { amount: 1 },
    });
    assert('grant one credit', grant.status === 200 || grant.status === 201, grant);
    const ownerToken = await login(`${slug}@example.test`, password);
    const mediaBefore = await request('GET', '/admin/media', { token: ownerToken, slug });

    const image = await request('POST', '/admin/ai/image', {
      token: ownerToken,
      slug,
      body: { prompt: 'A clean studio product photograph of a metal bottle' },
    });
    assert('reject balance below the full image price', image.status === 402, image);

    const balance = await request('GET', '/admin/ai/balance', { token: ownerToken, slug });
    assert('preserve the partial balance', balance.json?.aiCredits === 1, balance);
    const mediaAfter = await request('GET', '/admin/media', { token: ownerToken, slug });
    assert(
      'create no media asset before full-price reservation',
      Array.isArray(mediaBefore.json) &&
        Array.isArray(mediaAfter.json) &&
        mediaAfter.json.length === mediaBefore.json.length,
      { before: mediaBefore.json?.length, after: mediaAfter.json?.length },
    );
  } finally {
    if (tenantId) {
      await request('DELETE', `/platform/tenants/${tenantId}`, { token: adminToken });
    }
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
