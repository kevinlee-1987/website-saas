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
  DATABASE_URL: 'postgresql://app:strong@database.internal:5432/sitebuilder',
  REDIS_URL: 'rediss://cache.internal:6379',
  ROOT_DOMAIN: 'sitebuilder.acme.test',
  CORS_ORIGINS: 'https://app.sitebuilder.acme.test',
  APP_PUBLIC_BASE: 'https://app.sitebuilder.acme.test',
  JWT_SECRET: 'f3da0cc23cf54e45b933231124cbcc9f4aec714571423ccd',
  PLATFORM_ADMIN_PASSWORD: 'Z1x9!pQ4#vN8@sL2',
  S3_ACCESS_KEY_ID: 'AKIAIOSFODNN7EXAMPLE',
  S3_SECRET_ACCESS_KEY: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
  S3_BUCKET: 'sitebuilder-production-media',
  S3_PUBLIC_BASE: 'https://media.sitebuilder.acme.test',
  CF_API_TOKEN: 'cf-production-token-value',
  CF_ZONE_ID: '8f134eb1a63a4691b2b3b70956752af5',
  CF_FALLBACK_ORIGIN: 'origin.sitebuilder.acme.test',
  TRUST_PROXY: '1',
  METRICS_TOKEN: 'cfae5a5fd7874dff8878177460b851df',
  MFA_ENCRYPTION_KEY: 'bf1fbd06bfca45e9b10519b4fe536653',
  RESEND_API_KEY: 're_4e34178c8f534df5a901d46b4228dbfb',
  EMAIL_FROM: 'Site Builder <noreply@sitebuilder.acme.test>',
  RELEASE_SHA: '0123456789abcdef0123456789abcdef01234567',
  AI_FORCE_STUB: '0',
  AI_PROVIDER: 'claude',
  ANTHROPIC_API_KEY: 'sk-ant-api03-production-provider-value',
};

check('secure production environment passes', validateProductionEnvironment(secure).length === 0);
check('non-production does not require production providers', validateProductionEnvironment({ NODE_ENV: 'test' }).length === 0);

for (const [name, patch, expected] of [
  ['localhost root rejected', { ROOT_DOMAIN: 'localhost' }, 'ROOT_DOMAIN'],
  ['missing database rejected', { DATABASE_URL: '' }, 'DATABASE_URL'],
  ['missing Redis rejected', { REDIS_URL: '' }, 'REDIS_URL'],
  ['localhost CORS rejected', { CORS_ORIGINS: 'http://localhost:3200' }, 'CORS_ORIGINS'],
  ['HTTP public URL rejected', { APP_PUBLIC_BASE: 'http://example.com' }, 'APP_PUBLIC_BASE'],
  ['local media storage rejected', { S3_BUCKET: '' }, 'S3_'],
  ['Cloudflare stub rejected', { CF_API_TOKEN: '' }, 'CF_'],
  ['short metrics token rejected', { METRICS_TOKEN: 'short' }, 'METRICS_TOKEN'],
  ['short MFA encryption key rejected', { MFA_ENCRYPTION_KEY: 'short' }, 'MFA_ENCRYPTION_KEY'],
  ['email stub rejected', { RESEND_API_KEY: '' }, 'RESEND_API_KEY'],
  ['AI forced stub rejected', { AI_FORCE_STUB: '1' }, 'AI_FORCE_STUB'],
  ['missing selected AI key rejected', { ANTHROPIC_API_KEY: '' }, 'ANTHROPIC_API_KEY'],
  ['placeholder selected AI key rejected', { ANTHROPIC_API_KEY: 'replace-me' }, 'ANTHROPIC_API_KEY'],
  ['unknown AI provider rejected', { AI_PROVIDER: 'unknown' }, 'AI_PROVIDER'],
  ['missing release identity rejected', { RELEASE_SHA: '' }, 'RELEASE_SHA'],
  ['short release identity rejected', { RELEASE_SHA: 'abc123' }, 'RELEASE_SHA'],
  ['weak platform password rejected', { PLATFORM_ADMIN_PASSWORD: 'change-me' }, 'PLATFORM_ADMIN_PASSWORD'],
  ['long placeholder platform password rejected', { PLATFORM_ADMIN_PASSWORD: 'replace-with-a-strong-secret' }, 'PLATFORM_ADMIN_PASSWORD'],
  ['placeholder JWT secret rejected', { JWT_SECRET: 'replace-with-at-least-48-random-characters' }, 'JWT_SECRET'],
  ['placeholder S3 credentials rejected', { S3_ACCESS_KEY_ID: 'replace-me' }, 'S3_'],
  ['placeholder Cloudflare token rejected', { CF_API_TOKEN: 'replace-me' }, 'CF_'],
  ['placeholder metrics token rejected', { METRICS_TOKEN: 'replace-with-at-least-32-random-characters' }, 'METRICS_TOKEN'],
] as const) {
  const errors = validateProductionEnvironment({ ...secure, ...patch });
  check(name, errors.some((message) => message.includes(expected)));
}

console.log(`\n结果: ${passed} 通过, ${failed} 失败`);
if (failed) process.exitCode = 1;
