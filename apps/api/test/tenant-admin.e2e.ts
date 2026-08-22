// 自测脚本:验收 平台层租户详情 + 编辑(套餐/联系资料)。
// 前提:API 已起在 http://localhost:3001,DB 已 seed,TenantModule 已接进 app.module。
// 运行(由 Commander 整合后,THROTTLE_DISABLED=1):tsx test/tenant-admin.e2e.ts
// 本 sub-agent 不自行启动 :3001,仅保证编译通过。

// 铺业务夹具需要直连(验的是删除路径本身,不是下单流程)。
import { PrismaClient } from '@prisma/client';

const BASE = process.env.API_BASE ?? 'http://localhost:3001';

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
  opts: { token?: string; slug?: string; body?: any } = {},
) {
  const headers: Record<string, string> = {};
  if (opts.body) headers['content-type'] = 'application/json';
  if (opts.token) headers['authorization'] = `Bearer ${opts.token}`;
  if (opts.slug) headers['x-tenant-slug'] = opts.slug;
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

async function main() {
  console.log('=== 登录 ===');
  const adminLogin = await login((process.env.PLATFORM_ADMIN_EMAIL ?? 'admin@yourdomain.com'), (process.env.PLATFORM_ADMIN_PASSWORD ?? 'dev-only-change-me'));
  check('平台超管登录 200', adminLogin.status === 200, adminLogin.status);
  const adminToken: string = adminLogin.json?.token;

  const ownerLogin = await login('owner@demo.com', 'demo1234');
  check('demo owner 登录 200', ownerLogin.status === 200, ownerLogin.status);
  const ownerToken: string = ownerLogin.json?.token;
  const demoSlug = 'demo';

  console.log('=== 准备 SALES / SUPPORT 平台员工(幂等:已存在则复用) ===');
  const salesEmail = 'e2e-sales@yourdomain.com';
  const supportEmail = 'e2e-support@yourdomain.com';
  const staffPwd = 'staffpwd-1234';
  // POST 已存在会 409,不影响后续登录;两者都尝试创建。
  await req('POST', '/platform/admins', {
    token: adminToken,
    body: { email: salesEmail, password: staffPwd, name: 'E2E Sales', role: 'SALES' },
  });
  await req('POST', '/platform/admins', {
    token: adminToken,
    body: { email: supportEmail, password: staffPwd, name: 'E2E Support', role: 'SUPPORT' },
  });
  const salesToken: string = (await login(salesEmail, staffPwd)).json?.token;
  const supportToken: string = (await login(supportEmail, staffPwd)).json?.token;
  check('SALES 登录拿到 token', !!salesToken, salesToken);
  check('SUPPORT 登录拿到 token', !!supportToken, supportToken);

  console.log('=== 开通带 contact 的租户 ===');
  const slug = `e2e-tn-${Date.now()}`;
  const ownerEmail = `${slug}-owner@e2e.com`;
  const create = await req('POST', '/platform/tenants', {
    token: adminToken,
    body: {
      slug,
      name: 'E2E 租户',
      ownerEmail,
      ownerPassword: 'ownerpwd-1234',
      plan: 'free',
      contactName: '王联系人',
      contactPhone: '13800001111',
      contactEmail: 'contact@e2e.com',
    },
  });
  check('开通租户 201', create.status === 201, create.status);
  const tenantId: string = create.json?.id;
  check('返回 tenantId', !!tenantId, create.json);

  console.log('=== GET 详情:contact + owners + aiCredits + 计数 ===');
  const detail = await req('GET', `/platform/tenants/${tenantId}`, {
    token: adminToken,
  });
  check('详情 200', detail.status === 200, detail.status);
  check('plan=free', detail.json?.plan === 'free', detail.json?.plan);
  check('contactName 回显', detail.json?.contactName === '王联系人', detail.json?.contactName);
  check('contactPhone 回显', detail.json?.contactPhone === '13800001111', detail.json?.contactPhone);
  check('contactEmail 回显', detail.json?.contactEmail === 'contact@e2e.com', detail.json?.contactEmail);
  check('aiCredits 为数字', typeof detail.json?.aiCredits === 'number', detail.json?.aiCredits);
  check('memberCount=1', detail.json?.memberCount === 1, detail.json?.memberCount);
  check('siteCount=1', detail.json?.siteCount === 1, detail.json?.siteCount);
  check(
    'owners 含 OWNER 邮箱',
    Array.isArray(detail.json?.owners) &&
      detail.json.owners.some(
        (o: any) => o.email === ownerEmail && o.role === 'OWNER',
      ),
    detail.json?.owners,
  );

  console.log('=== 详情 404:不存在的 id ===');
  const notFound = await req('GET', '/platform/tenants/nonexistent-id', {
    token: adminToken,
  });
  check('不存在租户 → 404', notFound.status === 404, notFound.status);

  console.log('=== PATCH 改 plan=pro + 改手机 → 详情反映 ===');
  const patch = await req('PATCH', `/platform/tenants/${tenantId}`, {
    token: adminToken,
    body: { plan: 'pro', contactPhone: '13900002222' },
  });
  check('编辑 200', patch.status === 200, patch.status);
  check('返回 plan=pro', patch.json?.plan === 'pro', patch.json?.plan);
  check('返回新手机', patch.json?.contactPhone === '13900002222', patch.json?.contactPhone);
  // 未传字段不动:contactName 仍为原值
  check('未传 contactName 不变', patch.json?.contactName === '王联系人', patch.json?.contactName);
  // 二次 GET 确认持久化
  const detail2 = await req('GET', `/platform/tenants/${tenantId}`, {
    token: adminToken,
  });
  check('再查 plan=pro', detail2.json?.plan === 'pro', detail2.json?.plan);
  check('再查新手机', detail2.json?.contactPhone === '13900002222', detail2.json?.contactPhone);

  console.log('=== plan 非法 → 400 ===');
  const badPlan = await req('PATCH', `/platform/tenants/${tenantId}`, {
    token: adminToken,
    body: { plan: 'ultra-premium' },
  });
  check('非法 plan → 400', badPlan.status === 400, badPlan.status);

  console.log('=== 角色:SALES 可编辑 / SUPPORT 不可 / 租户 token 403 ===');
  const salesPatch = await req('PATCH', `/platform/tenants/${tenantId}`, {
    token: salesToken,
    body: { contactName: '李销售改' },
  });
  check('SALES 可编辑 200', salesPatch.status === 200, salesPatch.status);
  check('SALES 改名生效', salesPatch.json?.contactName === '李销售改', salesPatch.json?.contactName);

  // SUPPORT 可查看(与 list 一致)但不可编辑
  const supportGet = await req('GET', `/platform/tenants/${tenantId}`, {
    token: supportToken,
  });
  check('SUPPORT 可查看 200', supportGet.status === 200, supportGet.status);
  const supportPatch = await req('PATCH', `/platform/tenants/${tenantId}`, {
    token: supportToken,
    body: { contactName: '不该成功' },
  });
  check('SUPPORT 编辑 → 403', supportPatch.status === 403, supportPatch.status);

  // 租户 token 访问平台路由 → 403
  const tenantHitsDetail = await req('GET', `/platform/tenants/${tenantId}`, {
    token: ownerToken,
    slug: demoSlug,
  });
  check('租户 token 查详情 → 403', tenantHitsDetail.status === 403, tenantHitsDetail.status);
  const tenantHitsPatch = await req('PATCH', `/platform/tenants/${tenantId}`, {
    token: ownerToken,
    slug: demoSlug,
    body: { contactName: 'x' },
  });
  check('租户 token 编辑 → 403', tenantHitsPatch.status === 403, tenantHitsPatch.status);

  console.log('=== 无 token → 401 ===');
  const noAuth = await req('GET', `/platform/tenants/${tenantId}`);
  check('无 token 查详情 → 401', noAuth.status === 401, noAuth.status);

  console.log('=== 硬删:有询价单和订单的租户也要能删 ===');
  {
    // 这条盯的是一个**只在有业务数据时才出现**的坑:
    // QuoteItem.product 与 Order.quote 是必填且刻意非级联(商业记录要留痕),
    // 只靠 schema 级联删租户时,这两条外键会挡住整个删除并回滚。
    //
    // 症状极隐蔽:空租户一删就成功,**只有产生过询价的租户删不掉** ——
    // 也就是平台后台「删除用户」对新客户永远好用、对有业务的老客户永远报错。
    // 原来的用例删的正是一个空租户,所以一直没发现。
    const prisma = new PrismaClient();
    try {
      const busySlug = `del-busy-${Math.random().toString(36).slice(2, 7)}`;
      const created = await req('POST', '/platform/tenants', {
        token: adminToken,
        body: {
          slug: busySlug,
          name: '有业务的租户',
          ownerEmail: `${busySlug}@demo.com`,
          ownerPassword: 'delpass12345678',
        },
      });
      check('建带业务的租户 201', created.status === 201, created.json ?? created.status);
      const busyId: string = created.json?.id;

      // 直接铺数据:这里要验的是删除路径,不是下单流程本身。
      const product = await prisma.product.create({
        data: {
          tenantId: busyId,
          title: '测试产品',
          slug: `p-${busySlug}`,
          status: 'PUBLISHED',
        },
      });
      const quote = await prisma.quote.create({
        data: {
          tenantId: busyId,
          buyerName: '测试买家',
          buyerEmail: `buyer-${busySlug}@example.com`,
          incoterm: 'FOB',
          total: '100.00',
        },
      });
      await prisma.quoteItem.create({
        data: { quoteId: quote.id, productId: product.id, qty: 1, unitPrice: '100.00' },
      });
      await prisma.order.create({
        data: { tenantId: busyId, quoteId: quote.id, total: '100.00' },
      });

      const delBusy = await req('DELETE', `/platform/tenants/${busyId}`, {
        token: adminToken,
      });
      check('**有询价单的租户也能删** 200', delBusy.status === 200, delBusy.json ?? delBusy.status);
      const left = await prisma.tenant.count({ where: { id: busyId } });
      check('租户确实没了', left === 0, left);
      // 关联数据要一起走,不能留下指向已删租户的孤儿行。
      const orphanQuotes = await prisma.quote.count({ where: { tenantId: busyId } });
      check('询价单一并清掉', orphanQuotes === 0, orphanQuotes);
    } finally {
      await prisma.$disconnect();
    }
  }

  console.log('=== 清理:硬删测试租户 ===');
  const del = await req('DELETE', `/platform/tenants/${tenantId}`, {
    token: adminToken,
  });
  check('删除测试租户 200', del.status === 200, del.status);

  console.log(`\n=== 结果: ${pass} PASS / ${fail} FAIL ===`);
  if (fail > 0) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
