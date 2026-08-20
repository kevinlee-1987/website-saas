// CRM 线索与转化漏斗 e2e(节点 7.2)。
// 覆盖:
//   1) 公开表单提交 → 自动建 FORM 线索,买家字段(姓名/邮箱/公司/电话)按 key 启发式提取。
//   2) 公开询价提交 → 自动建 QUOTE 线索;出报价 → 阶段 QUOTED;转订单 → 阶段 WON + closedAt。
//   3) 手工建线索、分配负责人(仅本租户成员)、阶段推进/备注 → 只追加的操作记录流水。
//   4) 跨租户隔离:第二租户既看不到本租户线索列表,也取不到本租户线索详情(404)。
//   5) 越权:负责人传他站成员 userId → 400;EDITOR 角色访问线索 → 403(线索含买家 PII)。
//   6) 转化漏斗数字可验证:用本轮已知线索核对 total/won/winRate 与 reached 口径
//      (「已推进到更后阶段」不算作前置阶段流失;LOST 不在阶梯上)。
// 前提:API 已起在 http://localhost:3001,CrmModule 已接入,DB 已 seed。
// 运行: tsx test/crm.e2e.ts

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
  const uniq = Math.random().toString(36).slice(2, 7);

  console.log('=== 登录 ===');
  const ownerLogin = await login('owner@demo.com', 'demo1234');
  check('demo owner 登录 200', ownerLogin.status === 200, ownerLogin.status);
  const ownerToken: string = ownerLogin.json?.token;

  const adminLogin = await login(
    process.env.PLATFORM_ADMIN_EMAIL ?? 'admin@yourdomain.com',
    process.env.PLATFORM_ADMIN_PASSWORD ?? 'dev-only-change-me',
  );
  check('平台超管登录 200', adminLogin.status === 200, adminLogin.status);
  const adminToken: string = adminLogin.json?.token;

  // 第二租户(跨租户越权测试)
  const slug2 = `qa-${uniq}`;
  const createT2 = await req('POST', '/platform/tenants', {
    token: adminToken,
    body: {
      slug: slug2,
      name: 'CRM QA Tenant',
      ownerEmail: `crm-${uniq}@demo.com`,
      ownerPassword: 'qapass12345',
    },
  });
  check('平台建第二租户 201', createT2.status === 201, createT2.status);
  const owner2Login = await login(`crm-${uniq}@demo.com`, 'qapass12345');
  const owner2Token: string = owner2Login.json?.token;
  check('第二租户 owner 登录 200', owner2Login.status === 200, owner2Login.status);

  // ---------------------------------------------------------------
  console.log('=== 表单提交 → 自动建 FORM 线索 ===');
  const formSlug = `crm-form-${uniq}`;
  const formCreate = await req('POST', '/admin/forms', {
    token: ownerToken,
    slug: 'demo',
    body: {
      name: 'CRM 询盘表',
      slug: formSlug,
      fields: [
        { key: 'name', label: '姓名', type: 'text', required: true },
        { key: 'contact_email', label: '邮箱', type: 'email', required: true },
        { key: 'company_name', label: '公司', type: 'text', required: false },
        { key: 'mobile', label: '手机', type: 'tel', required: false },
        { key: 'remark', label: '备注', type: 'textarea', required: false },
      ],
    },
  });
  check('建表单 201', formCreate.status === 201, formCreate.status);

  const buyerEmail = `buyer-${uniq}@example.com`;
  const submit = await req('POST', `/site/forms/${formSlug}/submit`, {
    slug: 'demo',
    body: {
      data: {
        name: '王采购',
        contact_email: buyerEmail,
        company_name: `${uniq} 贸易有限公司`,
        mobile: '+86 13800000000',
        remark: '想要 500 件报价',
      },
    },
  });
  check('公开提交 201', submit.status === 201, submit.status);

  const leadsAfterForm = await req('GET', `/admin/leads?q=${uniq}`, {
    token: ownerToken,
    slug: 'demo',
  });
  check('列线索 200', leadsAfterForm.status === 200, leadsAfterForm.status);
  const formLead = (leadsAfterForm.json?.items ?? []).find(
    (l: any) => l.source === 'FORM' && l.buyerEmail === buyerEmail,
  );
  check('表单提交自动建线索', !!formLead, leadsAfterForm.json);
  check('线索初始阶段 NEW', formLead?.stage === 'NEW', formLead?.stage);
  check('买家姓名提取正确', formLead?.buyerName === '王采购', formLead?.buyerName);
  check(
    '公司字段提取正确',
    formLead?.buyerCompany === `${uniq} 贸易有限公司`,
    formLead?.buyerCompany,
  );
  check(
    '电话字段提取正确',
    formLead?.buyerPhone === '+86 13800000000',
    formLead?.buyerPhone,
  );
  check('线索关联提交单据', typeof formLead?.formSubmissionId === 'string', formLead);

  // 重复读不应重复建(捕获幂等 —— 同一 submission 只有一条线索)
  const dupCheck = await req('GET', `/admin/leads?q=${buyerEmail}`, {
    token: ownerToken,
    slug: 'demo',
  });
  check('同一提交只产生一条线索', dupCheck.json?.total === 1, dupCheck.json?.total);

  console.log('=== 线索详情:自动捕获留 CREATED 流水 ===');
  const formLeadDetail = await req('GET', `/admin/leads/${formLead?.id}`, {
    token: ownerToken,
    slug: 'demo',
  });
  check('取详情 200', formLeadDetail.status === 200, formLeadDetail.status);
  const created0 = (formLeadDetail.json?.activities ?? []).find(
    (a: any) => a.type === 'CREATED',
  );
  check('有 CREATED 流水', !!created0, formLeadDetail.json?.activities);
  check('CREATED 流水注明来源表单', (created0?.body ?? '').includes('CRM 询盘表'), created0);
  check('系统捕获无 actor', created0?.actor === undefined, created0?.actor);

  // ---------------------------------------------------------------
  console.log('=== 询价 → 线索,出报价/转订单驱动阶段 ===');
  const products = await req('GET', '/admin/products', {
    token: ownerToken,
    slug: 'demo',
  });
  const published = (products.json?.items ?? products.json ?? []).find(
    (p: any) => p.status === 'PUBLISHED',
  );
  check('demo 有已上架产品(用于询价)', !!published, products.json);

  const quoteBuyer = `qbuyer-${uniq}@example.com`;
  const quote = await req('POST', '/site/quotes', {
    slug: 'demo',
    body: {
      buyerName: '李外贸',
      buyerEmail: quoteBuyer,
      incoterm: 'FOB',
      currency: 'USD',
      items: [{ productId: published?.id, qty: 100 }],
    },
  });
  check('公开询价 201', quote.status === 201, quote.status);
  const quoteId = quote.json?.id;

  const quoteLeads = await req('GET', `/admin/leads?source=QUOTE&q=${quoteBuyer}`, {
    token: ownerToken,
    slug: 'demo',
  });
  const quoteLead = (quoteLeads.json?.items ?? [])[0];
  check('询价自动建线索', !!quoteLead, quoteLeads.json);
  check('线索来源 QUOTE', quoteLead?.source === 'QUOTE', quoteLead?.source);
  check('线索关联询价单', quoteLead?.quoteId === quoteId, quoteLead);

  // 出报价 → QUOTED
  const priced = await req('POST', `/admin/quotes/${quoteId}/price`, {
    token: ownerToken,
    slug: 'demo',
    body: { items: [{ productId: published?.id, unitPrice: '12.50' }] },
  });
  check('出报价 200', priced.status === 200, priced.status);

  const afterPrice = await req('GET', `/admin/leads/${quoteLead?.id}`, {
    token: ownerToken,
    slug: 'demo',
  });
  check('出报价后线索阶段 QUOTED', afterPrice.json?.stage === 'QUOTED', afterPrice.json?.stage);
  const stageLog = (afterPrice.json?.activities ?? []).find(
    (a: any) => a.type === 'STAGE_CHANGE' && a.toStage === 'QUOTED',
  );
  check('写入 STAGE_CHANGE 流水', !!stageLog, afterPrice.json?.activities);
  check('流水记录来源阶段 NEW', stageLog?.fromStage === 'NEW', stageLog?.fromStage);
  check('流水带操作人', !!stageLog?.actor?.email, stageLog?.actor);

  // 转订单 → WON
  const toOrder = await req('POST', `/admin/quotes/${quoteId}/to-order`, {
    token: ownerToken,
    slug: 'demo',
  });
  check('转订单 201', toOrder.status === 201, toOrder.status);

  const afterOrder = await req('GET', `/admin/leads/${quoteLead?.id}`, {
    token: ownerToken,
    slug: 'demo',
  });
  check('转订单后线索阶段 WON', afterOrder.json?.stage === 'WON', afterOrder.json?.stage);
  check('WON 记录关闭时间', typeof afterOrder.json?.closedAt === 'string', afterOrder.json?.closedAt);

  // ---------------------------------------------------------------
  console.log('=== 手工建线索 + 负责人 + 阶段推进 + 备注 ===');
  const members = await req('GET', '/admin/members', {
    token: ownerToken,
    slug: 'demo',
  });
  const ownerMember = (members.json ?? []).find((m: any) => m.role === 'OWNER');
  const ownerUserId = ownerMember?.userId ?? ownerMember?.user?.id;
  check('拿到本租户成员 userId', typeof ownerUserId === 'string', members.json);

  const manual = await req('POST', '/admin/leads', {
    token: ownerToken,
    slug: 'demo',
    body: {
      buyerName: `展会客户 ${uniq}`,
      buyerEmail: `expo-${uniq}@example.com`,
      buyerCompany: 'Expo Ltd',
      ownerUserId,
      value: 8800,
      currency: 'USD',
      note: '广交会名片',
    },
  });
  check('手工建线索 201', manual.status === 201, manual.status);
  check('来源 MANUAL', manual.json?.source === 'MANUAL', manual.json?.source);
  check('负责人已分配', manual.json?.owner?.userId === ownerUserId, manual.json?.owner);
  check('金额回显', manual.json?.value === 8800, manual.json?.value);
  const manualId = manual.json?.id;

  const advanced = await req('PATCH', `/admin/leads/${manualId}`, {
    token: ownerToken,
    slug: 'demo',
    body: { stage: 'QUALIFIED', note: '已确认预算' },
  });
  check('推进阶段 200', advanced.status === 200, advanced.status);
  check('阶段变为 QUALIFIED', advanced.json?.stage === 'QUALIFIED', advanced.json?.stage);
  check(
    '阶段变更写流水',
    (advanced.json?.activities ?? []).some(
      (a: any) => a.type === 'STAGE_CHANGE' && a.fromStage === 'NEW' && a.toStage === 'QUALIFIED',
    ),
    advanced.json?.activities,
  );
  check(
    '附带备注单独成一条 NOTE',
    (advanced.json?.activities ?? []).some(
      (a: any) => a.type === 'NOTE' && a.body === '已确认预算',
    ),
    advanced.json?.activities,
  );

  const noted = await req('POST', `/admin/leads/${manualId}/notes`, {
    token: ownerToken,
    slug: 'demo',
    body: { body: '电话跟进:下周寄样' },
  });
  check('加备注 201', noted.status === 201, noted.status);
  check(
    '备注进流水且带操作人',
    (noted.json?.activities ?? []).some(
      (a: any) => a.body === '电话跟进:下周寄样' && !!a.actor?.email,
    ),
    noted.json?.activities,
  );

  // 取消负责人
  const unassigned = await req('PATCH', `/admin/leads/${manualId}`, {
    token: ownerToken,
    slug: 'demo',
    body: { ownerUserId: null },
  });
  check('取消负责人 200', unassigned.status === 200, unassigned.status);
  check('负责人已清空', unassigned.json?.owner === undefined, unassigned.json?.owner);
  check(
    '取消分配写 OWNER_CHANGE 流水',
    (unassigned.json?.activities ?? []).some((a: any) => a.type === 'OWNER_CHANGE'),
    unassigned.json?.activities,
  );

  console.log('=== 过滤与分页 ===');
  const unassignedList = await req('GET', '/admin/leads?ownerUserId=unassigned&limit=200', {
    token: ownerToken,
    slug: 'demo',
  });
  check(
    'unassigned 过滤只回未分配',
    (unassignedList.json?.items ?? []).every((l: any) => l.owner === undefined),
    unassignedList.json?.items?.slice(0, 2),
  );
  const stageFilter = await req('GET', '/admin/leads?stage=WON&limit=200', {
    token: ownerToken,
    slug: 'demo',
  });
  check(
    'stage 过滤只回该阶段',
    (stageFilter.json?.items ?? []).every((l: any) => l.stage === 'WON'),
    stageFilter.json?.items?.slice(0, 2),
  );
  const badStage = await req('GET', '/admin/leads?stage=NOPE', {
    token: ownerToken,
    slug: 'demo',
  });
  check('非法 stage → 400', badStage.status === 400, badStage.status);
  const paged = await req('GET', '/admin/leads?limit=1', {
    token: ownerToken,
    slug: 'demo',
  });
  check('分页 limit 生效', (paged.json?.items ?? []).length === 1, paged.json?.items?.length);
  check('分页 total 为全量', (paged.json?.total ?? 0) >= 3, paged.json?.total);

  // ---------------------------------------------------------------
  console.log('=== 跨租户隔离 ===');
  const t2List = await req('GET', `/admin/leads?q=${uniq}`, {
    token: owner2Token,
    slug: slug2,
  });
  check('第二租户列表 200', t2List.status === 200, t2List.status);
  check('第二租户看不到本租户线索', (t2List.json?.total ?? 0) === 0, t2List.json);

  const t2Get = await req('GET', `/admin/leads/${manualId}`, {
    token: owner2Token,
    slug: slug2,
  });
  check('第二租户按 id 取本租户线索 → 404', t2Get.status === 404, t2Get.status);

  const t2Patch = await req('PATCH', `/admin/leads/${manualId}`, {
    token: owner2Token,
    slug: slug2,
    body: { stage: 'WON' },
  });
  check('第二租户改本租户线索 → 404', t2Patch.status === 404, t2Patch.status);

  // 负责人只能是本租户成员:拿第二租户 owner 的 userId 来分配 → 400
  const t2Members = await req('GET', '/admin/members', {
    token: owner2Token,
    slug: slug2,
  });
  const foreignMember = (t2Members.json ?? [])[0];
  const foreignUserId = foreignMember?.userId ?? foreignMember?.user?.id;
  const crossAssign = await req('PATCH', `/admin/leads/${manualId}`, {
    token: ownerToken,
    slug: 'demo',
    body: { ownerUserId: foreignUserId },
  });
  check('负责人传他站成员 → 400', crossAssign.status === 400, crossAssign.status);

  console.log('=== RBAC:线索含买家 PII,EDITOR 不可见 ===');
  const editorEmail = `crm-editor-${uniq}@demo.com`;
  const invite = await req('POST', '/admin/members/invite', {
    token: ownerToken,
    slug: 'demo',
    body: { email: editorEmail, role: 'EDITOR', initialPassword: 'editorpass12345' },
  });
  check('邀请 EDITOR 成员 201', invite.status === 201, invite.status);
  const editorLogin = await login(editorEmail, 'editorpass12345');
  const editorToken: string = editorLogin.json?.token;
  const editorList = await req('GET', '/admin/leads', {
    token: editorToken,
    slug: 'demo',
  });
  check('EDITOR 访问线索 → 403', editorList.status === 403, editorList.status);
  const noToken = await req('GET', '/admin/leads', { slug: 'demo' });
  check('未登录访问线索 → 401', noToken.status === 401, noToken.status);

  // ---------------------------------------------------------------
  console.log('=== 转化漏斗(数字可核对)===');
  // 独立时间窗:用第二租户造一批已知线索,避免 demo 历史数据干扰。
  const t2Members2 = await req('GET', '/admin/members', {
    token: owner2Token,
    slug: slug2,
  });
  const t2Owner = (t2Members2.json ?? [])[0];
  const t2OwnerId = t2Owner?.userId ?? t2Owner?.user?.id;

  const madeIds: string[] = [];
  for (let i = 0; i < 5; i++) {
    const r = await req('POST', '/admin/leads', {
      token: owner2Token,
      slug: slug2,
      body: {
        buyerName: `漏斗客户${i}`,
        buyerEmail: `funnel-${uniq}-${i}@example.com`,
        ownerUserId: i < 3 ? t2OwnerId : undefined,
        value: 1000,
      },
    });
    madeIds.push(r.json?.id);
  }
  // 阶段布置:0 → WON(经 QUALIFIED);1 → LOST(经 CONTACTED);2 → QUOTED;3、4 停在 NEW。
  await req('PATCH', `/admin/leads/${madeIds[0]}`, {
    token: owner2Token, slug: slug2, body: { stage: 'QUALIFIED' },
  });
  await req('PATCH', `/admin/leads/${madeIds[0]}`, {
    token: owner2Token, slug: slug2, body: { stage: 'WON' },
  });
  await req('PATCH', `/admin/leads/${madeIds[1]}`, {
    token: owner2Token, slug: slug2, body: { stage: 'CONTACTED' },
  });
  await req('PATCH', `/admin/leads/${madeIds[1]}`, {
    token: owner2Token, slug: slug2, body: { stage: 'LOST', lostReason: '价格不合适' },
  });
  await req('PATCH', `/admin/leads/${madeIds[2]}`, {
    token: owner2Token, slug: slug2, body: { stage: 'QUOTED' },
  });

  const funnel = await req('GET', '/admin/leads/funnel', {
    token: owner2Token,
    slug: slug2,
  });
  check('漏斗 200', funnel.status === 200, funnel.status);
  check('总数 5', funnel.json?.total === 5, funnel.json?.total);
  check('赢单 1', funnel.json?.won === 1, funnel.json?.won);
  check('丢单 1', funnel.json?.lost === 1, funnel.json?.lost);
  check('进行中 3', funnel.json?.open === 3, funnel.json?.open);
  check('赢单率 0.2', funnel.json?.winRate === 0.2, funnel.json?.winRate);
  check('成交金额 1000', funnel.json?.wonValue === 1000, funnel.json?.wonValue);

  const byStage = new Map(
    (funnel.json?.stages ?? []).map((s: any) => [s.stage, s]),
  );
  check('NEW reached = 5(全部都曾在 NEW)', (byStage.get('NEW') as any)?.reached === 5, byStage.get('NEW'));
  check('NEW current = 2', (byStage.get('NEW') as any)?.current === 2, byStage.get('NEW'));
  // reached 口径:流水到达过,或当前阶段在阶梯上不早于它(已推进到更后 = 视为通过)。
  // 1 号走到 CONTACTED 后 LOST:算到达过 CONTACTED,但不倒推为到达过 QUALIFIED。
  check(
    'CONTACTED reached = 3(0/2 号已推进更后 + 1 号经过)',
    (byStage.get('CONTACTED') as any)?.reached === 3,
    byStage.get('CONTACTED'),
  );
  check(
    'QUALIFIED reached = 2(LOST 的 1 号不倒推为到达过)',
    (byStage.get('QUALIFIED') as any)?.reached === 2,
    byStage.get('QUALIFIED'),
  );
  check('QUOTED reached = 2', (byStage.get('QUOTED') as any)?.reached === 2, byStage.get('QUOTED'));
  check('WON reached = 1', (byStage.get('WON') as any)?.reached === 1, byStage.get('WON'));
  check('LOST reached = 1', (byStage.get('LOST') as any)?.reached === 1, byStage.get('LOST'));
  check('NEW reachedRate = 1', (byStage.get('NEW') as any)?.reachedRate === 1, byStage.get('NEW'));

  const manualSource = (funnel.json?.bySource ?? []).find((s: any) => s.key === 'MANUAL');
  check('来源分组 MANUAL 共 5', manualSource?.total === 5, funnel.json?.bySource);
  const assignedOwner = (funnel.json?.byOwner ?? []).find((o: any) => o.key === t2OwnerId);
  const unassignedOwner = (funnel.json?.byOwner ?? []).find((o: any) => o.key === 'unassigned');
  check('负责人分组:已分配 3', assignedOwner?.total === 3, funnel.json?.byOwner);
  check('负责人分组:未分配 2', unassignedOwner?.total === 2, funnel.json?.byOwner);
  check('未分配标签友好', unassignedOwner?.label === '未分配', unassignedOwner);

  // 时间窗过滤:取一个过去的空窗口 → 0
  const emptyWindow = await req(
    'GET',
    '/admin/leads/funnel?from=2000-01-01&to=2000-02-01',
    { token: owner2Token, slug: slug2 },
  );
  check('空时间窗 total = 0', emptyWindow.json?.total === 0, emptyWindow.json?.total);
  const badWindow = await req(
    'GET',
    '/admin/leads/funnel?from=2026-01-01&to=2025-01-01',
    { token: owner2Token, slug: slug2 },
  );
  check('from 晚于 to → 400', badWindow.status === 400, badWindow.status);
  const badDate = await req('GET', '/admin/leads/funnel?from=not-a-date', {
    token: owner2Token,
    slug: slug2,
  });
  check('非法日期 → 400', badDate.status === 400, badDate.status);

  console.log(`\n=== 结果: ${pass} PASS / ${fail} FAIL ===`);
  if (fail > 0) process.exit(1);
}

main().catch((e) => {
  console.error('测试脚本异常:', e);
  process.exit(1);
});
