// 商业化节点 1 安全验收（公开 HTTP seam）。
// 前提：API 已启动、数据库已 seed。测试只通过 API 准备/验证/清理数据。

const BASE = process.env.API_BASE ?? 'http://localhost:3001';

let pass = 0;
let fail = 0;

function check(name: string, condition: boolean, extra?: unknown): void {
  if (condition) {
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
  let json: any = null;
  try {
    json = await response.json();
  } catch {
    // Some successful DELETE responses may not have JSON.
  }
  return { status: response.status, json };
}

function login(email: string, password: string) {
  return req('POST', '/auth/login', { body: { email, password } });
}

async function main(): Promise<void> {
  console.log('=== 节点 1 / 切片 1：租户 OWNER 不能改写共享用户密码 ===');

  const platformEmail = process.env.PLATFORM_ADMIN_EMAIL ?? 'admin@yourdomain.com';
  const platformPassword =
    process.env.PLATFORM_ADMIN_PASSWORD ?? 'dev-only-change-me';
  const platformLogin = await login(platformEmail, platformPassword);
  check('平台管理员登录成功', platformLogin.status === 200, platformLogin.status);
  const platformToken: string | undefined = platformLogin.json?.token;
  if (!platformToken) throw new Error('缺少平台管理员 token，无法准备验收数据');

  const nonce = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const attackerSlug = `sec-a-${nonce}`;
  const victimSlug = `sec-b-${nonce}`;
  const attackerEmail = `owner-${attackerSlug}@example.test`;
  const victimEmail = `owner-${victimSlug}@example.test`;
  const attackerPassword = 'attacker-owner-1234';
  const victimPassword = 'victim-original-1234';
  const chosenPassword = 'attacker-chosen-1234';
  const tenantIds: string[] = [];
  const platformAdminIds: string[] = [];

  try {
    const attackerTenant = await req('POST', '/platform/tenants', {
      token: platformToken,
      body: {
        slug: attackerSlug,
        name: 'Security Attacker Tenant',
        ownerEmail: attackerEmail,
        plan: 'pro',
        ownerPassword: attackerPassword,
      },
    });
    check('创建 A 租户', attackerTenant.status === 201, attackerTenant.status);
    if (attackerTenant.json?.id) tenantIds.push(attackerTenant.json.id);

    const victimTenant = await req('POST', '/platform/tenants', {
      token: platformToken,
      body: {
        slug: victimSlug,
        name: 'Security Victim Tenant',
        ownerEmail: victimEmail,
        plan: 'pro',
        ownerPassword: victimPassword,
      },
    });
    check('创建 B 租户', victimTenant.status === 201, victimTenant.status);
    if (victimTenant.json?.id) tenantIds.push(victimTenant.json.id);

    const attackerLogin = await login(attackerEmail, attackerPassword);
    check('A 租户 OWNER 登录成功', attackerLogin.status === 200, attackerLogin.status);
    const attackerToken: string | undefined = attackerLogin.json?.token;
    if (!attackerToken) throw new Error('缺少 A 租户 OWNER token');

    const inviteVictim = await req('POST', '/admin/members/invite', {
      token: attackerToken,
      slug: attackerSlug,
      body: { email: victimEmail, role: 'EDITOR' },
    });
    check('A 可邀请已存在用户', inviteVictim.status === 201, inviteVictim.status);
    const victimMembershipId: string | undefined = inviteVictim.json?.membershipId;
    if (!victimMembershipId) throw new Error('邀请响应缺少 membershipId');

    const reset = await req('PATCH', '/admin/members/password', {
      token: attackerToken,
      slug: attackerSlug,
      body: { membershipId: victimMembershipId, newPassword: chosenPassword },
    });
    check('租户 OWNER 修改成员全局密码被拒绝', reset.status === 403, reset.status);

    const victimOriginalLogin = await login(victimEmail, victimPassword);
    check(
      'B 租户 OWNER 原密码保持有效',
      victimOriginalLogin.status === 200,
      victimOriginalLogin.status,
    );

    console.log('\n=== 节点 1 / 切片 2：移除成员后旧 token 立即失效 ===');
    const editorEmail = `editor-${attackerSlug}@example.test`;
    const editorPassword = 'editor-password-1234';
    const inviteEditor = await req('POST', '/admin/members/invite', {
      token: attackerToken,
      slug: attackerSlug,
      body: {
        email: editorEmail,
        role: 'EDITOR',
        initialPassword: editorPassword,
      },
    });
    check('创建待移除成员', inviteEditor.status === 201, inviteEditor.status);
    const editorMembershipId: string | undefined =
      inviteEditor.json?.membershipId;
    if (!editorMembershipId) throw new Error('缺少待移除成员 membershipId');

    const editorLogin = await login(editorEmail, editorPassword);
    check('待移除成员登录成功', editorLogin.status === 200, editorLogin.status);
    const editorToken: string | undefined = editorLogin.json?.token;
    if (!editorToken) throw new Error('缺少待移除成员 token');

    const beforeRemoval = await req('GET', '/admin/site', {
      token: editorToken,
      slug: attackerSlug,
    });
    check('移除前 token 可访问租户', beforeRemoval.status === 200, beforeRemoval.status);

    const removeEditor = await req(
      'DELETE',
      `/admin/members/${editorMembershipId}`,
      { token: attackerToken, slug: attackerSlug },
    );
    check('租户 OWNER 移除成员成功', removeEditor.status === 200, removeEditor.status);

    const afterRemoval = await req('GET', '/admin/site', {
      token: editorToken,
      slug: attackerSlug,
    });
    check(
      '成员被移除后旧 token 立即被拒绝',
      afterRemoval.status === 401 || afterRemoval.status === 403,
      afterRemoval.status,
    );

    console.log('\n=== 节点 1 / 切片 3：删除平台员工后旧 token 立即失效 ===');
    const staffEmail = `staff-${nonce}@example.test`;
    const staffPassword = 'support-password-1234';
    const createStaff = await req('POST', '/platform/admins', {
      token: platformToken,
      body: {
        email: staffEmail,
        password: staffPassword,
        name: 'Disposable support staff',
        role: 'SUPPORT',
      },
    });
    check('创建待删除平台员工', createStaff.status === 201, createStaff.status);
    const staffId: string | undefined = createStaff.json?.id;
    if (!staffId) throw new Error('缺少平台员工 id');
    platformAdminIds.push(staffId);

    const staffLogin = await login(staffEmail, staffPassword);
    check('平台员工登录成功', staffLogin.status === 200, staffLogin.status);
    const staffToken: string | undefined = staffLogin.json?.token;
    if (!staffToken) throw new Error('缺少平台员工 token');

    const staffBeforeDelete = await req('GET', '/platform/tenants', {
      token: staffToken,
    });
    check('删除前员工 token 可访问平台', staffBeforeDelete.status === 200, staffBeforeDelete.status);

    const deleteStaff = await req('DELETE', `/platform/admins/${staffId}`, {
      token: platformToken,
    });
    check('删除平台员工成功', deleteStaff.status === 200, deleteStaff.status);
    platformAdminIds.splice(platformAdminIds.indexOf(staffId), 1);

    const staffAfterDelete = await req('GET', '/platform/tenants', {
      token: staffToken,
    });
    check(
      '员工被删除后旧 token 立即被拒绝',
      staffAfterDelete.status === 401 || staffAfterDelete.status === 403,
      staffAfterDelete.status,
    );

    console.log('\n=== 节点 1 / 切片 4：租户可禁用匿名站点 AI ===');
    const disablePublicAi = await req('PATCH', '/admin/site', {
      token: attackerToken,
      slug: attackerSlug,
      body: { publicAiEnabled: false },
    });
    check('租户禁用匿名站点 AI', disablePublicAi.status === 200, disablePublicAi.status);
    if (disablePublicAi.status !== 200) {
      throw new Error('无法禁用匿名站点 AI');
    }

    const disabledPublicAi = await req('POST', '/site/ai-chat', {
      slug: attackerSlug,
      body: { message: 'Please quote this product.' },
    });
    check('已禁用的匿名站点 AI 拒绝请求', disabledPublicAi.status === 403, disabledPublicAi.status);

    console.log('\n=== 节点 1 / 切片 5：匿名站点 AI 每日租户级限额 ===');
    const enableWithDailyLimit = await req('PATCH', '/admin/site', {
      token: attackerToken,
      slug: attackerSlug,
      body: { publicAiEnabled: true, publicAiDailyRequestLimit: 1 },
    });
    check(
      '启用匿名 AI 并设置每日限额',
      enableWithDailyLimit.status === 200,
      enableWithDailyLimit.status,
    );

    const firstPublicAi = await req('POST', '/site/ai-chat', {
      slug: attackerSlug,
      body: { message: 'First daily request.' },
    });
    check('每日限额内的第 1 次请求被接受', firstPublicAi.status === 200, firstPublicAi.status);

    const secondPublicAi = await req('POST', '/site/ai-chat', {
      slug: attackerSlug,
      body: { message: 'Second daily request.' },
    });
    check('超过每日限额的请求被拒绝', secondPublicAi.status === 429, secondPublicAi.status);

    console.log('\n=== 节点 1 / 切片 6：修改密码后旧 token 立即失效 ===');
    const changePassword = await req('POST', '/auth/change-password', {
      token: attackerToken,
      body: {
        oldPassword: attackerPassword,
        newPassword: 'attacker-owner-new-1234',
      },
    });
    check('租户 OWNER 自助修改密码成功', changePassword.status === 200, changePassword.status);

    const oldTokenAfterPasswordChange = await req('GET', '/admin/site', {
      token: attackerToken,
      slug: attackerSlug,
    });
    check(
      '修改密码后旧 token 立即被拒绝',
      oldTokenAfterPasswordChange.status === 401 ||
        oldTokenAfterPasswordChange.status === 403,
      oldTokenAfterPasswordChange.status,
    );
  } finally {
    for (const adminId of platformAdminIds.reverse()) {
      await req('DELETE', `/platform/admins/${adminId}`, { token: platformToken });
    }
    for (const tenantId of tenantIds.reverse()) {
      await req('DELETE', `/platform/tenants/${tenantId}`, { token: platformToken });
    }
  }

  console.log(`\n节点 1 / 切片 1：${pass} passed, ${fail} failed`);
  process.exit(fail > 0 ? 1 : 0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
