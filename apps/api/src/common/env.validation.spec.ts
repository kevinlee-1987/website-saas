import { validateProductionEnvironment } from './env.validation';

let passed = 0;
let failed = 0;

function check(name: string, condition: boolean): void {
  if (condition) {
    passed++;
    console.log(`  PASS  ${name}`);
  } else {
    failed++;
    console.log(`  FAIL  ${name}`);
  }
}

const secure = {
  NODE_ENV: 'production',
  ROOT_DOMAIN: 'example.com',
  CORS_ORIGINS: 'https://app.example.com',
  APP_PUBLIC_BASE: 'https://app.example.com',
  PLATFORM_ADMIN_PASSWORD: 'a-long-production-password',
  S3_ACCESS_KEY_ID: 'key',
  S3_SECRET_ACCESS_KEY: 'secret',
  S3_BUCKET: 'media',
  S3_PUBLIC_BASE: 'https://media.example.com',
  CF_API_TOKEN: 'cf-token',
  CF_ZONE_ID: 'zone',
  CF_FALLBACK_ORIGIN: 'ssl.example.com',
  TRUST_PROXY: '1',
  METRICS_TOKEN: 'metrics-token-at-least-thirty-two-characters',
  MFA_ENCRYPTION_KEY: 'mfa-encryption-key-at-least-thirty-two-characters',
  RESEND_API_KEY: 'resend-production-key',
  EMAIL_FROM: 'Site Builder <noreply@example.com>',
  RELEASE_SHA: 'abc123',
  AI_FORCE_STUB: '0',
  AI_PROVIDER: 'claude',
  ANTHROPIC_API_KEY: 'provider-key',
};

check('secure production environment passes', validateProductionEnvironment(secure).length === 0);
check('non-production does not require production providers', validateProductionEnvironment({ NODE_ENV: 'test' }).length === 0);

for (const [name, patch, expected] of [
  ['localhost root rejected', { ROOT_DOMAIN: 'localhost' }, 'ROOT_DOMAIN'],
  ['localhost CORS rejected', { CORS_ORIGINS: 'http://localhost:3200' }, 'CORS_ORIGINS'],
  ['HTTP public URL rejected', { APP_PUBLIC_BASE: 'http://example.com' }, 'APP_PUBLIC_BASE'],
  ['local media storage rejected', { S3_BUCKET: '' }, 'S3_'],
  ['Cloudflare stub rejected', { CF_API_TOKEN: '' }, 'CF_'],
  ['short metrics token rejected', { METRICS_TOKEN: 'short' }, 'METRICS_TOKEN'],
  ['short MFA encryption key rejected', { MFA_ENCRYPTION_KEY: 'short' }, 'MFA_ENCRYPTION_KEY'],
  ['email stub rejected', { RESEND_API_KEY: '' }, 'RESEND_API_KEY'],
  ['AI forced stub rejected', { AI_FORCE_STUB: '1' }, 'AI_FORCE_STUB'],
  ['missing selected AI key rejected', { ANTHROPIC_API_KEY: '' }, 'ANTHROPIC_API_KEY'],
  ['unknown AI provider rejected', { AI_PROVIDER: 'unknown' }, 'AI_PROVIDER'],
  ['missing release identity rejected', { RELEASE_SHA: '' }, 'RELEASE_SHA'],
  ['weak platform password rejected', { PLATFORM_ADMIN_PASSWORD: 'change-me' }, 'PLATFORM_ADMIN_PASSWORD'],
] as const) {
  const errors = validateProductionEnvironment({ ...secure, ...patch });
  check(name, errors.some((message) => message.includes(expected)));
}

console.log(`\n结果: ${passed} 通过, ${failed} 失败`);
if (failed) process.exitCode = 1;
