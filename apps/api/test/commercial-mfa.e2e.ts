import { createHmac } from 'node:crypto';

const API = process.env.API_BASE ?? 'http://localhost:3001';
const email = process.env.PLATFORM_ADMIN_EMAIL ?? 'admin@example.com';
const password = process.env.PLATFORM_ADMIN_PASSWORD ?? 'change-me';
let passed = 0;
let failed = 0;

function check(name: string, condition: boolean): void {
  if (condition) { passed++; console.log(`  PASS  ${name}`); }
  else { failed++; console.log(`  FAIL  ${name}`); }
}

async function request(path: string, options: RequestInit = {}) {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: { 'content-type': 'application/json', ...(options.headers ?? {}) },
  });
  const body = await response.json().catch(() => ({}));
  return { status: response.status, body };
}

function decodeBase32(value: string): Buffer {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const char of value.replace(/=+$/, '').toUpperCase()) {
    bits += alphabet.indexOf(char).toString(2).padStart(5, '0');
  }
  const bytes: number[] = [];
  for (let index = 0; index + 8 <= bits.length; index += 8) {
    bytes.push(Number.parseInt(bits.slice(index, index + 8), 2));
  }
  return Buffer.from(bytes);
}

function currentTotp(secret: string): string {
  const counter = Math.floor(Date.now() / 30_000);
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac('sha1', decodeBase32(secret)).update(message).digest();
  const offset = digest[digest.length - 1]! & 0x0f;
  const binary = (digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return binary.toString().padStart(6, '0');
}

async function main() {
console.log('=== 节点 6.1：MFA 身份保护 ===');
const login = await request('/auth/login', {
  method: 'POST', body: JSON.stringify({ email, password }),
});
check('平台管理员可先用密码登录', login.status === 200 && Boolean(login.body.token));
let token = login.body.token as string;

const statusBefore = await request('/auth/mfa/status', {
  headers: { authorization: `Bearer ${token}` },
});
check('初始 MFA 状态可读取', statusBefore.status === 200 && statusBefore.body.enabled === false);

const setup = await request('/auth/mfa/setup', {
  method: 'POST', headers: { authorization: `Bearer ${token}` },
  body: JSON.stringify({ password }),
});
check('验证当前密码后生成 MFA secret', setup.status === 201 && /^[A-Z2-7]+$/.test(setup.body.secret));
check('setup 返回标准 otpauth URI', String(setup.body.otpauthUri).startsWith('otpauth://totp/'));

const enable = await request('/auth/mfa/enable', {
  method: 'POST', headers: { authorization: `Bearer ${token}` },
  body: JSON.stringify({ code: currentTotp(setup.body.secret) }),
});
check('正确 TOTP 可启用 MFA', enable.status === 200 && enable.body.enabled === true);
check('启用时只展示一次恢复码', Array.isArray(enable.body.recoveryCodes) && enable.body.recoveryCodes.length === 8);
const recoveryCode = enable.body.recoveryCodes?.[0] as string;

const oldSession = await request('/auth/mfa/status', {
  headers: { authorization: `Bearer ${token}` },
});
check('启用 MFA 后旧会话立即失效', oldSession.status === 401);

const challenged = await request('/auth/login', {
  method: 'POST', body: JSON.stringify({ email, password }),
});
check('密码正确时只返回 MFA challenge', challenged.status === 200 && challenged.body.mfaRequired === true && !challenged.body.token);
const challengeToken = challenged.body.challengeToken as string;
const challengeCannotAct = await request('/auth/change-password', {
  method: 'POST', headers: { authorization: `Bearer ${challengeToken}` },
  body: JSON.stringify({ oldPassword: password, newPassword: `${password}-unused` }),
});
check('challenge token 不能访问普通鉴权接口', challengeCannotAct.status === 401);

const badVerify = await request('/auth/mfa/verify', {
  method: 'POST', body: JSON.stringify({ challengeToken, code: '000000' }),
});
check('错误二次验证码被拒绝', badVerify.status === 401);
const verified = await request('/auth/mfa/verify', {
  method: 'POST', body: JSON.stringify({ challengeToken, code: currentTotp(setup.body.secret) }),
});
check('正确二次验证码签发完整会话', verified.status === 200 && Boolean(verified.body.token));
token = verified.body.token as string;

const recoveryLogin = await request('/auth/login', {
  method: 'POST', body: JSON.stringify({ email, password }),
});
const recoveryVerify = await request('/auth/mfa/verify', {
  method: 'POST', body: JSON.stringify({ challengeToken: recoveryLogin.body.challengeToken, code: recoveryCode }),
});
check('恢复码可以登录一次', recoveryVerify.status === 200 && Boolean(recoveryVerify.body.token));
const reused = await request('/auth/mfa/verify', {
  method: 'POST', body: JSON.stringify({ challengeToken: recoveryLogin.body.challengeToken, code: recoveryCode }),
});
check('恢复码消费后不能复用', reused.status === 401);

const disable = await request('/auth/mfa/disable', {
  method: 'POST', headers: { authorization: `Bearer ${token}` },
  body: JSON.stringify({ password, code: currentTotp(setup.body.secret) }),
});
check('验证密码和 TOTP 后可撤销 MFA', disable.status === 200 && disable.body.enabled === false);
const normalAgain = await request('/auth/login', {
  method: 'POST', body: JSON.stringify({ email, password }),
});
check('撤销后恢复普通密码登录', normalAgain.status === 200 && Boolean(normalAgain.body.token));

console.log(`\n结果: ${passed} 通过, ${failed} 失败`);
if (failed) process.exitCode = 1;
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
