// 自测脚本:开通申请(公开提交 + 平台处理 + 开通建租户)。
// 前提:API 已起在 http://localhost:3001(THROTTLE_DISABLED=1),DB 已迁移到 signup_application。
// 运行:cd apps/api && npx tsx test/signup.e2e.ts
import { PrismaClient } from '@prisma/client';

const BASE = process.env.API_BASE ?? 'http://localhost:3001';
const prisma = new PrismaClient();

let pass = 0;
let fail = 0;
function check(name: string, cond: boolean, extra?: unknown) {
  if (cond) {
    pass++;
    console.log(`  PASS  ${name}`);
  } else {
    fail++;
    console.log(`  FAIL  ${name}`, extra ?? '');
  }
}

async function req(
  method: string,
  path: string,
  opts: { token?: string; body?: any } = {},
) {
  const headers: Record<string, string> = {};
  if (opts.body) headers['content-type'] = 'application/json';
  if (opts.token) headers['authorization'] = `Bearer ${opts.token}`;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  let json: any = null;
  try {
    json = await res.json();
  } catch {
    /* no body */
  }
  return { status: res.status, json };
}

async function login(email: string, password: string) {
  return req('POST', '/auth/login', { body: { email, password } });
}

const nonce = Date.now();
const emailA = `signup-a-${nonce}@example.test`;
const emailB = `signup-b-${nonce}@example.test`;
const emailC = `signup-c-${nonce}@example.test`;
const emailHoney = `signup-honey-${nonce}@example.test`;
const resellerSlug = `signup-agency-${nonce}`;
const resellerOwnerEmail = `owner-${resellerSlug}@example.test`;
const tenantSlug = `signup-tn-${nonce}`;
const ownerPassword = 'signup-owner-pass-1234';

const baseBody = (email: string, extra: Record<string, unknown> = {}) => ({
  companyName: '测试公司',
  industry: 'manufacturing',
  businessDesc: '做工业阀门出口',
  contactName: '张三',
  email,
  phone: '13800000000',
  wechat: 'zhangsan',
  planIntent: 'pro',
  ...extra,
});

async function main() {
  console.log('=== 登录平台超管 ===');
  const adminLogin = await login(
    process.env.PLATFORM_ADMIN_EMAIL ?? 'admin@yourdomain.com',
    process.env.PLATFORM_ADMIN_PASSWORD ?? 'dev-only-change-me',
  );
  check('平台超管登录 200', adminLogin.status === 200, adminLogin.status);
  const adminToken: string = adminLogin.json?.token;

  let resellerId: string | undefined;
  let tenantId: string | undefined;
  const applicationIds: string[] = [];

  try {
    console.log('=== 建 ACTIVE 经销商 ===');
    const reseller = await req('POST', '/platform/resellers', {
      token: adminToken,
      body: {
        slug: resellerSlug,
        name: 'Signup Agency',
        ownerEmail: resellerOwnerEmail,
        ownerPassword: 'agency-owner-password-x',
      },
    });
    check('平台创建经销商 201', reseller.status === 201, reseller.status);
    resellerId = reseller.json?.id;

    console.log('=== 公开提交 ===');
    const submitA = await req('POST', '/public/signup-applications', { body: baseBody(emailA) });
    check('公开提交 201', submitA.status === 201, submitA.status);
    check(
      '收据结构 {id, status:RECEIVED}',
      typeof submitA.json?.id === 'string' &&
        submitA.json?.status === 'RECEIVED' &&
        Object.keys(submitA.json ?? {}).length === 2,
      submitA.json,
    );
    const idA: string = submitA.json?.id;
    if (idA) applicationIds.push(idA);

    const submitA2 = await req('POST', '/public/signup-applications', {
      body: baseBody(emailA.toUpperCase(), { companyName: '另一家' }),
    });
    check('同邮箱二次提交返回同一 id', submitA2.status === 201 && submitA2.json?.id === idA, submitA2.json);
    const rowsA = await prisma.signupApplication.count({ where: { email: emailA } });
    check('同邮箱只落一行', rowsA === 1, rowsA);

    const honey = await req('POST', '/public/signup-applications', {
      body: baseBody(emailHoney, { website: 'http://spam.example' }),
    });
    check('蜜罐提交 201', honey.status === 201 && honey.json?.status === 'RECEIVED', honey);
    check('蜜罐 id 像 cuid', /^c[a-z0-9]{24}$/.test(honey.json?.id ?? ''), honey.json?.id);
    const honeyRows = await prisma.signupApplication.count({ where: { email: emailHoney } });
    check('蜜罐不落库', honeyRows === 0, honeyRows);

    const noEmail = await req('POST', '/public/signup-applications', {
      body: { ...baseBody(emailB), email: undefined },
    });
    check('缺 email → 400', noEmail.status === 400, noEmail.status);
    const badPlan = await req('POST', '/public/signup-applications', {
      body: baseBody(emailB, { planIntent: 'gold' }),
    });
    check('planIntent 非法 → 400', badPlan.status === 400, badPlan.status);
    const badRef = await req('POST', '/public/signup-applications', {
      body: baseBody(emailB, { ref: 'Bad Slug!' }),
    });
    check('ref 非 slug → 400', badRef.status === 400, badRef.status);

    console.log('=== 经销商归属 ===');
    const submitB = await req('POST', '/public/signup-applications', {
      body: baseBody(emailB, { ref: resellerSlug }),
    });
    check('带 ref 提交 201', submitB.status === 201, submitB.status);
    const idB: string = submitB.json?.id;
    if (idB) applicationIds.push(idB);

    const submitC = await req('POST', '/public/signup-applications', {
      body: baseBody(emailC, { ref: `nope-${nonce}` }),
    });
    check('未知 ref 提交不报错 201', submitC.status === 201, submitC.status);
    const idC: string = submitC.json?.id;
    if (idC) applicationIds.push(idC);

    console.log('=== 平台列表 / 详情 ===');
    const list = await req('GET', '/platform/signup-applications', { token: adminToken });
    check('平台列表 200', list.status === 200, list.status);
    const items: any[] = Array.isArray(list.json) ? list.json : [];
    const itemA = items.find((x) => x.id === idA);
    const itemB = items.find((x) => x.id === idB);
    const itemC = items.find((x) => x.id === idC);
    check('列表含刚提交的申请', !!itemA && !!itemB && !!itemC);
    check('列表项没有 ip 字段', items.every((x) => !('ip' in x)), Object.keys(itemA ?? {}));
    check('邮箱已小写归一', itemA?.email === emailA, itemA?.email);
    check('A 的 reseller 为 null', itemA?.reseller === null, itemA?.reseller);
    check('B 归属经销商 slug 正确', itemB?.reseller?.slug === resellerSlug, itemB?.reseller);
    check('未知 ref 的 C reseller 为 null', itemC?.reseller === null, itemC?.reseller);
    check('planIntent 只存 key', itemA?.planIntent === 'pro', itemA?.planIntent);

    const filtered = await req('GET', '/platform/signup-applications?status=pending', { token: adminToken });
    check('status 过滤 200 且全为 PENDING', filtered.status === 200 && filtered.json.every((x: any) => x.status === 'PENDING'));
    const badStatus = await req('GET', '/platform/signup-applications?status=nope', { token: adminToken });
    check('非法 status → 400', badStatus.status === 400, badStatus.status);

    const detail = await req('GET', `/platform/signup-applications/${idA}`, { token: adminToken });
    check('详情 200 且无 ip', detail.status === 200 && detail.json?.id === idA && !('ip' in detail.json), detail.json);
    const missing = await req('GET', `/platform/signup-applications/nope-${nonce}`, { token: adminToken });
    check('不存在 → 404', missing.status === 404, missing.status);

    console.log('=== 流转 PATCH ===');
    const contacted = await req('PATCH', `/platform/signup-applications/${idA}`, {
      token: adminToken,
      body: { status: 'CONTACTED', note: '已电话联系' },
    });
    check('PATCH CONTACTED 200', contacted.status === 200 && contacted.json?.status === 'CONTACTED', contacted.json);
    check('reviewedBy / reviewedAt 已写', !!contacted.json?.reviewedBy && !!contacted.json?.reviewedAt, contacted.json);
    check('note 已写', contacted.json?.note === '已电话联系', contacted.json?.note);
    const patchActivated = await req('PATCH', `/platform/signup-applications/${idA}`, {
      token: adminToken,
      body: { status: 'ACTIVATED' },
    });
    check('PATCH ACTIVATED → 400', patchActivated.status === 400, patchActivated.status);

    console.log('=== 开通 ===');
    const badActivate = await req('POST', `/platform/signup-applications/${idB}/activate`, {
      token: adminToken,
      body: { slug: 'Bad Slug', name: 'x', ownerPassword: 'short' },
    });
    check('开通参数非法 → 400', badActivate.status === 400, badActivate.status);

    const activate = await req('POST', `/platform/signup-applications/${idB}/activate`, {
      token: adminToken,
      body: { slug: tenantSlug, name: '测试公司站点', ownerPassword, plan: 'pro' },
    });
    check('activate 200', activate.status === 200, activate);
    check('status ACTIVATED', activate.json?.status === 'ACTIVATED', activate.json?.status);
    check('tenantId 非空', typeof activate.json?.tenantId === 'string' && activate.json.tenantId.length > 0, activate.json?.tenantId);
    check('tenantSlug 回填', activate.json?.tenantSlug === tenantSlug, activate.json?.tenantSlug);
    check('reseller 带出 {id,slug,name}', activate.json?.reseller?.id === resellerId && activate.json?.reseller?.slug === resellerSlug, activate.json?.reseller);
    tenantId = activate.json?.tenantId;

    const tenantRow = tenantId
      ? await prisma.tenant.findUnique({ where: { id: tenantId }, select: { resellerId: true, plan: true, contactEmail: true, contactName: true } })
      : null;
    check('租户 resellerId 正确', tenantRow?.resellerId === resellerId, tenantRow);
    check('租户 plan / 联系资料来自申请', tenantRow?.plan === 'pro' && tenantRow?.contactEmail === emailB && tenantRow?.contactName === '张三', tenantRow);

    const ownerLogin = await login(emailB, ownerPassword);
    check('新 OWNER 能登录', ownerLogin.status === 200 && !!ownerLogin.json?.token, ownerLogin.status);
    const ownerToken: string | undefined = ownerLogin.json?.token;

    const forbidden = await req('GET', '/platform/signup-applications', { token: ownerToken });
    check('租户 token 访问平台列表 → 403', forbidden.status === 403, forbidden.status);
    const anon = await req('GET', '/platform/signup-applications');
    check('匿名访问平台列表 → 401', anon.status === 401, anon.status);

    const activateAgain = await req('POST', `/platform/signup-applications/${idB}/activate`, {
      token: adminToken,
      body: { slug: `${tenantSlug}-2`, name: 'x', ownerPassword },
    });
    check('再次 activate → 409', activateAgain.status === 409, activateAgain.status);
    const patchAfterActivate = await req('PATCH', `/platform/signup-applications/${idB}`, {
      token: adminToken,
      body: { status: 'CONTACTED' },
    });
    check('已 ACTIVATED 再改状态 → 409', patchAfterActivate.status === 409, patchAfterActivate.status);

    console.log('=== 恢复路径:slug 已由申请邮箱持有 ===');
    // A 与 B 不同邮箱,用 B 的 slug 开通 A → 普通 slug 冲突 409(不是恢复)。
    const conflict = await req('POST', `/platform/signup-applications/${idA}/activate`, {
      token: adminToken,
      body: { slug: tenantSlug, name: 'x', ownerPassword },
    });
    check('他人 slug 冲突 → 409', conflict.status === 409, conflict.status);
    // 模拟"建成但回写失败":把 B 重置回 PENDING/tenantId=null,再用同 slug 开通 → 只回写不重建。
    await prisma.signupApplication.update({ where: { id: idB }, data: { status: 'PENDING', tenantId: null } });
    const tenantCountBefore = await prisma.tenant.count({ where: { slug: { startsWith: tenantSlug } } });
    const recover = await req('POST', `/platform/signup-applications/${idB}/activate`, {
      token: adminToken,
      body: { slug: tenantSlug, name: 'x', ownerPassword },
    });
    const tenantCountAfter = await prisma.tenant.count({ where: { slug: { startsWith: tenantSlug } } });
    check('恢复路径 200 + ACTIVATED + 同 tenantId', recover.status === 200 && recover.json?.status === 'ACTIVATED' && recover.json?.tenantId === tenantId, recover.json);
    check('恢复路径不重建租户', tenantCountBefore === tenantCountAfter, { tenantCountBefore, tenantCountAfter });
    // 反例:租户早于申请就存在(客户本来就有站,或有人拿别人的 OWNER 邮箱来申请)→ 不算恢复,照样 409。
    // 用"把申请的 createdAt 改到租户建成之后"来模拟"申请晚于租户"。
    await prisma.signupApplication.update({
      where: { id: idB },
      data: { status: 'PENDING', tenantId: null, createdAt: new Date(Date.now() + 60_000) },
    });
    const preexisting = await req('POST', `/platform/signup-applications/${idB}/activate`, {
      token: adminToken,
      body: { slug: tenantSlug, name: 'x', ownerPassword },
    });
    check('租户早于申请存在 → 不走恢复,409', preexisting.status === 409, preexisting.status);
    const stillPending = await prisma.signupApplication.findUnique({ where: { id: idB }, select: { status: true, tenantId: true } });
    check('该申请未被挂到既有租户', stillPending?.status === 'PENDING' && stillPending?.tenantId === null, stillPending);

    console.log('=== REJECTED 后不能开通 ===');
    const reject = await req('PATCH', `/platform/signup-applications/${idC}`, {
      token: adminToken,
      body: { status: 'REJECTED' },
    });
    check('PATCH REJECTED 200', reject.status === 200 && reject.json?.status === 'REJECTED', reject.json);
    const activateRejected = await req('POST', `/platform/signup-applications/${idC}/activate`, {
      token: adminToken,
      body: { slug: `${tenantSlug}-c`, name: 'x', ownerPassword },
    });
    check('REJECTED 后 activate → 409', activateRejected.status === 409, activateRejected.status);
  } finally {
    console.log('=== 清理 ===');
    if (applicationIds.length) {
      await prisma.signupApplication.deleteMany({ where: { id: { in: applicationIds } } });
    }
    if (tenantId) await req('DELETE', `/platform/tenants/${tenantId}`, { token: adminToken });
    if (resellerId) await req('DELETE', `/platform/resellers/${resellerId}`, { token: adminToken });
    await prisma.user.deleteMany({
      where: {
        email: { in: [emailB, resellerOwnerEmail] },
        memberships: { none: {} },
        resellerMemberships: { none: {} },
      },
    });
    await prisma.$disconnect();
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail > 0 ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
