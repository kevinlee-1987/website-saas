// 自定义域名 e2e(stub 模式可跑,无需真 CF):
//   ADMIN+ 加域名 → 列出(status PENDING、cnameTarget 来自 CF_FALLBACK_ORIGIN)→ refresh → 删除;
//   非法 hostname 400;重复 hostname 409;跨租户 refresh/delete 他人域名 404;
//   VIEWER/EDITOR 加域名被拒(需 ADMIN)。
// 前提:API 已起在 http://localhost:3001,DB 已 seed(slug=demo, owner@demo.com/demo1234)。
// stub 模式:.env 未配 CF_API_TOKEN/CF_ZONE_ID 时,CF 调用走 stub(create→pending,
//            get→pending,delete→空操作),应用层全链路可跑。真实模式需 CF 凭据,
//            状态会随 CF 签证推进到 ACTIVE。
// 运行: tsx test/domain.e2e.ts(本任务不自行运行,仅保证 tsc 通过)

// 外部供应商(Cloudflare)状态模拟需要直接改库,与 commercial-domain 同做法。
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
  console.log('=== 自定义域名(Cloudflare for SaaS / stub)===');

  const adminLogin = await login((process.env.PLATFORM_ADMIN_EMAIL ?? 'admin@yourdomain.com'), (process.env.PLATFORM_ADMIN_PASSWORD ?? 'dev-only-change-me'));
  check('平台超管登录 200', adminLogin.status === 200, adminLogin.status);
  const platformToken = adminLogin.json?.token;

  // 一次性租户 A(本租户)
  const slugA = 'dom-' + Math.random().toString(36).slice(2, 7);
  const ownerA = `owner-${slugA}@demo.com`;
  const createA = await req('POST', '/platform/tenants', {
    token: platformToken,
    body: { slug: slugA, name: 'Domain E2E A', ownerEmail: ownerA, ownerPassword: 'ownerpass1234', plan: 'pro' },
  });
  check('建测试租户 A 201', createA.status === 201, createA.status);

  // 一次性租户 B(他人,用于跨租户越权测试)
  const slugB = 'dom-' + Math.random().toString(36).slice(2, 7);
  const ownerB = `owner-${slugB}@demo.com`;
  const createB = await req('POST', '/platform/tenants', {
    token: platformToken,
    body: { slug: slugB, name: 'Domain E2E B', ownerEmail: ownerB, ownerPassword: 'ownerpass1234', plan: 'pro' },
  });
  check('建测试租户 B 201', createB.status === 201, createB.status);
  const tenantIdA = createA.json?.id;
  const tenantIdB = createB.json?.id;

  // OWNER(>= ADMIN) 登录两租户
  const ownerALogin = await login(ownerA, 'ownerpass1234');
  const ownerAToken = ownerALogin.json?.token;
  const ownerBLogin = await login(ownerB, 'ownerpass1234');
  const ownerBToken = ownerBLogin.json?.token;
  check('OWNER A/B 登录', !!ownerAToken && !!ownerBToken);

  // --- 加域名(OWNER 满足 ADMIN+)---
  const host = `e2e-${slugA}.example.com`;
  const add = await req('POST', '/admin/domains', {
    token: ownerAToken,
    slug: slugA,
    body: { hostname: host },
  });
  check('加域名 201', add.status === 201, add.status);
  check('加域名返回 PENDING(stub)', add.json?.status === 'PENDING', add.json?.status);
  const domainId = add.json?.id;

  console.log('=== 根域(apex)要给不同的指引 ===');
  {
    // 根域不能用普通 CNAME(DNS 规范:apex 上必须有 SOA/NS,CNAME 不允许与其他记录共存),
    // 多数 DNS 面板会直接拒绝。以前我们照样让客户去加 —— 他会卡在那里,
    // 面板报个看不懂的错,而后台显示"待验证",谁也不知道发生了什么。
    const apexHost = `apex-${slugA}.com`;
    const apexAdd = await req('POST', '/admin/domains', {
      token: ownerAToken, slug: slugA, body: { hostname: apexHost },
    });
    check('根域可以添加', apexAdd.status === 201, apexAdd.json ?? apexAdd.status);
    check('**标记为根域**', apexAdd.json?.isApex === true, apexAdd.json);
    check(
      '给出 www 备选',
      apexAdd.json?.wwwAlternative === `www.${apexHost}`,
      apexAdd.json?.wwwAlternative,
    );

    const subAdd = await req('POST', '/admin/domains', {
      token: ownerAToken, slug: slugA, body: { hostname: `www.sub-${slugA}.com` },
    });
    check('子域不标记为根域', subAdd.json?.isApex === false, subAdd.json?.isApex);
    check('子域不给 www 备选', !subAdd.json?.wwwAlternative, subAdd.json?.wwwAlternative);

    // 切换那一步的文案要说清根域的限制并给出路。
    const prisma = new PrismaClient();
    try {
      await prisma.domain.update({
        where: { id: apexAdd.json?.id },
        data: { status: 'READY', sslStatus: 'active' },
      });
      const list = await req('GET', '/admin/domains', { token: ownerAToken, slug: slugA });
      const apexRow = (list.json ?? []).find((d: any) => d.id === apexAdd.json?.id);
      const hint = apexRow?.records?.[0]?.hint ?? '';
      check('切换指引点明根域限制', hint.includes('根域名不能用普通 CNAME'), hint);
      check(
        '并给出可行的两条出路(展平 / 换 www)',
        (hint.includes('展平') || hint.includes('ALIAS')) && hint.includes(`www.${apexHost}`),
        hint,
      );
    } finally {
      await prisma.$disconnect();
    }

    await req('DELETE', `/admin/domains/${apexAdd.json?.id}`, {
      token: ownerAToken, slug: slugA,
    });
    await req('DELETE', `/admin/domains/${subAdd.json?.id}`, {
      token: ownerAToken, slug: slugA,
    });
  }

  console.log('=== 两步接入:先 TXT 验证,证书好了再切 CNAME ===');
  {
    // 这是本期的核心改动。以前用 HTTP DCV:客户必须先把 CNAME 指过来才能签证书,
    // 而他的域名此刻多半正跑着老网站 —— 流量一切过来、证书还没签出,
    // 访客看到满屏证书错误。改成 TXT 预验证后,证书先签好,切换才是瞬时无中断的。
    check('未就绪时 certReady=false', add.json?.certReady === false, add.json?.certReady);

    const records = add.json?.records ?? [];
    check('第一步给出验证记录', records.length > 0, records);
    check(
      '**第一步全是 TXT,一条 CNAME 都没有**',
      records.every((r: any) => r.type === 'TXT'),
      records.map((r: any) => r.type),
    );
    // 一次把 CNAME 也甩给客户,他多半会一起加上 —— 那就退化成会中断的老流程了。
    check(
      '第一步不下发路由记录',
      !records.some((r: any) => r.purpose === 'ROUTING'),
      records.map((r: any) => r.purpose),
    );
    check(
      '每条都说明不影响现有网站/邮箱',
      records.every((r: any) => typeof r.hint === 'string' && r.hint.includes('不会影响') || r.hint.includes('不影响')),
      records.map((r: any) => r.hint),
    );
    check(
      '记录带主机名与值(可直接转发给代理商)',
      records.every((r: any) => !!r.name && !!r.value),
      records,
    );

    // 模拟 CF 侧签发完成(外部供应商状态模拟,与域名 ACTIVE 同做法)。
    const prisma = new PrismaClient();
    try {
      await prisma.domain.update({
        where: { id: domainId },
        data: { status: 'READY', sslStatus: 'active' },
      });
      const ready = await req('GET', '/admin/domains', { token: ownerAToken, slug: slugA });
      const row = (ready.json ?? []).find((d: any) => d.id === domainId);
      check('证书就绪后 certReady=true', row?.certReady === true, row);
      const rr = row?.records ?? [];
      check('这一步才给 CNAME', rr.length === 1 && rr[0].type === 'CNAME', rr);
      check('标记为路由记录', rr[0]?.purpose === 'ROUTING', rr[0]);
      // 这条会真正切走流量,措辞必须让老板意识到这一点,不能和前面的 TXT 一个语气。
      check(
        '**明确告知这一步会切走流量**',
        (rr[0]?.hint ?? '').includes('停止显示') || (rr[0]?.hint ?? '').includes('切'),
        rr[0]?.hint,
      );

      // 切完之后不该再让客户加任何东西。
      await prisma.domain.update({
        where: { id: domainId },
        data: { status: 'ACTIVE' },
      });
      const done = await req('GET', '/admin/domains', { token: ownerAToken, slug: slugA });
      const activeRow = (done.json ?? []).find((d: any) => d.id === domainId);
      check('接入完成后不再有待办记录', (activeRow?.records ?? []).length === 0, activeRow?.records);
      check('完成态 certReady 仍为 true', activeRow?.certReady === true, activeRow);

      // 复位,后续用例仍按 PENDING 走。
      await prisma.domain.update({
        where: { id: domainId },
        data: { status: 'PENDING', sslStatus: 'pending_validation' },
      });
    } finally {
      await prisma.$disconnect();
    }
  }

  // --- 列出 ---
  const listed = await req('GET', '/admin/domains', { token: ownerAToken, slug: slugA });
  check('列域名 200', listed.status === 200, listed.status);
  const found = Array.isArray(listed.json)
    ? listed.json.find((d: any) => d.id === domainId)
    : null;
  check('列表含刚加域名', !!found, listed.json);
  check('cnameTarget 字段存在(来自 CF_FALLBACK_ORIGIN env)', found ? 'cnameTarget' in found : false);

  // --- 非法 hostname → 400 ---
  for (const bad of ['http://acme.com', 'acme.com/path', 'not a host', 'acme', '-bad.com']) {
    const r = await req('POST', '/admin/domains', {
      token: ownerAToken,
      slug: slugA,
      body: { hostname: bad },
    });
    check(`非法 hostname "${bad}" → 400`, r.status === 400, r.status);
  }

  // --- 重复 hostname → 409 ---
  const dup = await req('POST', '/admin/domains', {
    token: ownerAToken,
    slug: slugA,
    body: { hostname: host },
  });
  check('重复 hostname → 409', dup.status === 409, dup.status);

  // --- refresh(本租户)→ 200 ---
  const refresh = await req('POST', `/admin/domains/${domainId}/refresh`, {
    token: ownerAToken,
    slug: slugA,
  });
  check('refresh 本租户域名 200', refresh.status === 200, refresh.status);

  // --- 跨租户 refresh 他人域名 → 404 ---
  const refreshForeign = await req('POST', `/admin/domains/${domainId}/refresh`, {
    token: ownerBToken,
    slug: slugB,
  });
  check('跨租户 refresh 他人域名 → 404', refreshForeign.status === 404, refreshForeign.status);

  // --- 跨租户 delete 他人域名 → 404 ---
  const delForeign = await req('DELETE', `/admin/domains/${domainId}`, {
    token: ownerBToken,
    slug: slugB,
  });
  check('跨租户 delete 他人域名 → 404', delForeign.status === 404, delForeign.status);

  // --- VIEWER/EDITOR 加域名被拒(需 ADMIN)---
  for (const role of ['VIEWER', 'EDITOR'] as const) {
    const memberEmail = `${role.toLowerCase()}-${slugA}@demo.com`;
    const inv = await req('POST', '/admin/members/invite', {
      token: ownerAToken,
      slug: slugA,
      body: { email: memberEmail, role, initialPassword: 'memberpass1234' },
    });
    check(`邀请 ${role} 201`, inv.status === 201, inv.status);
    const mLogin = await login(memberEmail, 'memberpass1234');
    const mAdd = await req('POST', '/admin/domains', {
      token: mLogin.json?.token,
      slug: slugA,
      body: { hostname: `${role.toLowerCase()}-${slugA}.example.com` },
    });
    check(`${role} 加域名被拒 → 403`, mAdd.status === 403, mAdd.status);
  }

  // --- delete(本租户)→ 200,删后列表不再含 ---
  const del = await req('DELETE', `/admin/domains/${domainId}`, {
    token: ownerAToken,
    slug: slugA,
  });
  check('删本租户域名 200', del.status === 200, del.status);
  const afterDel = await req('GET', '/admin/domains', { token: ownerAToken, slug: slugA });
  const stillThere = Array.isArray(afterDel.json)
    ? afterDel.json.some((d: any) => d.id === domainId)
    : true;
  check('删后列表不含该域名', !stillThere);

  // --- 防抢占:ROOT_DOMAIN 本身不可绑(默认 localhost)→ 400 ---
  const rootBind = await req('POST', '/admin/domains', {
    token: ownerAToken,
    slug: slugA,
    body: { hostname: (process.env.ROOT_DOMAIN ?? 'localhost') + '' === 'localhost' ? 'sub.localhost' : `sub.${process.env.ROOT_DOMAIN}` },
  });
  // localhost 不是合法 FQDN(无 TLD),sub.localhost 同理 → 400(FQDN 或防抢占其一兜住)。
  check('绑定平台域子域被拒(400)', rootBind.status === 400, rootBind.status);

  // 清理:硬删两租户(级联删 Domain/成员)
  await req('DELETE', `/platform/tenants/${tenantIdA}`, { token: platformToken });
  await req('DELETE', `/platform/tenants/${tenantIdB}`, { token: platformToken });

  console.log('\n========================================');
  console.log(`结果: ${pass} 通过, ${fail} 失败`);
  console.log('========================================');
  if (fail > 0) process.exit(1);
}

main().catch((e) => {
  console.error('测试脚本异常:', e);
  process.exit(1);
});
