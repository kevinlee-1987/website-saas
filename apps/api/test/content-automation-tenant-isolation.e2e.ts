const BASE = process.env.API_BASE ?? 'http://localhost:3001';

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
  const json = await response.json().catch(() => null);
  return { status: response.status, json };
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
  const password = 'TenantIsolation123!';
  const slugA = `cat-a-${suffix}`;
  const slugB = `cat-b-${suffix}`;
  const adminToken = await login(
    process.env.PLATFORM_ADMIN_EMAIL ?? 'admin@yourdomain.com',
    process.env.PLATFORM_ADMIN_PASSWORD ?? 'dev-only-change-me',
  );
  const tenantIds: string[] = [];

  try {
    for (const slug of [slugA, slugB]) {
      const created = await request('POST', '/platform/tenants', {
        token: adminToken,
        body: {
          slug,
          name: `Category isolation ${slug}`,
          ownerEmail: `${slug}@example.test`,
          ownerPassword: password,
        },
      });
      assert(`create ${slug}`, created.status === 201, created);
      tenantIds.push(created.json?.id);
    }

    const ownerA = await login(`${slugA}@example.test`, password);
    const ownerB = await login(`${slugB}@example.test`, password);
    const categoryB = await request('POST', '/admin/post-categories', {
      token: ownerB,
      slug: slugB,
      body: { name: 'Tenant B only', slug: `b-only-${suffix}` },
    });
    assert('create category in tenant B', categoryB.status === 201, categoryB);

    const crossTenantPatch = await request('PATCH', '/admin/content-automation', {
      token: ownerA,
      slug: slugA,
      body: { categoryId: categoryB.json?.id },
    });
    assert(
      'tenant A cannot reference tenant B category',
      crossTenantPatch.status === 404,
      crossTenantPatch,
    );

    const configA = await request('GET', '/admin/content-automation', {
      token: ownerA,
      slug: slugA,
    });
    assert('rejected category was not persisted', configA.json?.categoryId === undefined, configA);
  } finally {
    for (const tenantId of tenantIds.reverse()) {
      if (tenantId) await request('DELETE', `/platform/tenants/${tenantId}`, { token: adminToken });
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
