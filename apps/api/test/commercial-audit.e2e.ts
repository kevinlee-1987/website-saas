const API = process.env.API_BASE ?? 'http://localhost:3001';
const adminEmail = process.env.PLATFORM_ADMIN_EMAIL ?? 'admin@example.com';
const adminPassword = process.env.PLATFORM_ADMIN_PASSWORD ?? 'change-me';
let passed = 0, failed = 0;
function check(name: string, ok: boolean) { ok ? (passed++, console.log(`  PASS  ${name}`)) : (failed++, console.log(`  FAIL  ${name}`)); }
async function req(path: string, options: RequestInit = {}) {
  const response = await fetch(`${API}${path}`, { ...options, headers: { 'content-type': 'application/json', ...(options.headers ?? {}) } });
  return { status: response.status, body: await response.json().catch(() => ({})) };
}
async function login(email: string, password: string) {
  const result = await req('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
  return result.body.token as string;
}
async function main() {
console.log('=== 节点 6.2：只追加审计日志与隔离 ===');
const platform = await login(adminEmail, adminPassword);
const suffix = Date.now();
const slug = `audit-${suffix}`;
const ownerEmail = `owner-${suffix}@example.com`;
const ownerPassword = 'Audit-owner-password-123';
const created = await req('/platform/tenants', {
  method: 'POST', headers: { authorization: `Bearer ${platform}` },
  body: JSON.stringify({ slug, name: 'Audit Workspace', ownerEmail, ownerPassword, plan: 'pro' }),
});
check('准备审计 Workspace', created.status === 201);
const tenantId = created.body.id as string;
const owner = await login(ownerEmail, ownerPassword);
const tenantHeaders = { authorization: `Bearer ${owner}`, 'x-tenant-slug': slug };
const changed = await req('/admin/site', { method: 'PATCH', headers: tenantHeaders, body: JSON.stringify({ name: 'Audited Site' }) });
check('关键写操作成功', changed.status === 200);

const tenantAudit = await req('/admin/audit-events', { headers: tenantHeaders });
check('Workspace 管理员可读本 Workspace 审计', tenantAudit.status === 200 && Array.isArray(tenantAudit.body.items));
check('审计包含刚才的 PATCH', tenantAudit.body.items?.some((event: any) => event.method === 'PATCH' && event.path === '/admin/site' && event.statusCode === 200));
check('Workspace 审计不会出现其他 tenantId', tenantAudit.body.items?.every((event: any) => event.tenantId === tenantId));

const platformAudit = await req('/platform/audit-events', { headers: { authorization: `Bearer ${platform}` } });
check('平台可查看全局审计', platformAudit.status === 200 && platformAudit.body.items?.some((event: any) => event.path === '/platform/tenants'));
const cannotWrite = await req('/admin/audit-events', { method: 'POST', headers: tenantHeaders, body: JSON.stringify({ action: 'forge' }) });
check('租户不能伪造审计事件', cannotWrite.status === 404);

const resellerSlug = `audit-agency-${suffix}`;
const resellerEmail = `agency-${suffix}@example.com`;
const resellerPassword = 'Audit-agency-password-123';
const resellerCreated = await req('/platform/resellers', {
  method: 'POST', headers: { authorization: `Bearer ${platform}` },
  body: JSON.stringify({
    slug: resellerSlug, name: 'Audit Agency', ownerEmail: resellerEmail,
    ownerPassword: resellerPassword,
  }),
});
const resellerId = resellerCreated.body.id as string;
const resellerOwner = await login(resellerEmail, resellerPassword);
const resellerHeaders = {
  authorization: `Bearer ${resellerOwner}`,
  'x-reseller-slug': resellerSlug,
};
const resellerWorkspace = await req('/reseller/workspaces', {
  method: 'POST', headers: resellerHeaders,
  body: JSON.stringify({
    slug: `audit-child-${suffix}`, name: 'Audit Child',
    ownerEmail: `child-${suffix}@example.com`, ownerPassword: 'Audit-child-password-123',
  }),
});
const resellerAudit = await req('/reseller/audit-events', { headers: resellerHeaders });
check('Reseller 管理员可读本 Reseller 审计', resellerAudit.status === 200);
check('Reseller 审计严格隔离且包含创建 Workspace',
  resellerAudit.body.items?.length > 0 &&
  resellerAudit.body.items.every((event: any) => event.resellerId === resellerId) &&
  resellerAudit.body.items.some((event: any) => event.path === '/reseller/workspaces'));

await req(`/platform/tenants/${tenantId}`, { method: 'DELETE', headers: { authorization: `Bearer ${platform}` } });
if (resellerWorkspace.body.id) {
  await req(`/platform/tenants/${resellerWorkspace.body.id}`, { method: 'DELETE', headers: { authorization: `Bearer ${platform}` } });
}
if (resellerId) {
  await req(`/platform/resellers/${resellerId}`, { method: 'DELETE', headers: { authorization: `Bearer ${platform}` } });
}
console.log(`\n结果: ${passed} 通过, ${failed} 失败`);
if (failed) process.exitCode = 1;
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
