// Local acceptance harness: fixed disposable DB, no inherited provider credentials.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../../..');
process.chdir(root);
for (const name of Object.keys(process.env)) {
  if (/KEY|TOKEN|SECRET|PASSWORD|DATABASE|REDIS|SENTRY|SMTP|RESEND|^CF_|^R2_|^S3_|^AI_|^GEMINI|^OPENAI|^ANTHROPIC/.test(name)) process.env[name] = '';
}
const envFile = path.join(root, '.env');
if (fs.existsSync(envFile)) for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
  const match = line.trim().match(/^([^#=]+)=/);
  if (match) process.env[match[1].trim()] = '';
}
Object.assign(process.env, {
  DATABASE_URL: 'postgresql://release_test:release_test_only@127.0.0.1:55439/release_check?schema=public',
  NODE_ENV: 'test', PORT: '3311', API_BASE: 'http://127.0.0.1:3311', ROOT_DOMAIN: 'localhost',
  JWT_SECRET: 'isolated-release-test-secret-not-for-production-20260908',
  JWT_EXPIRES_IN: '7d',
  PLATFORM_ADMIN_EMAIL: 'release-admin@example.test', PLATFORM_ADMIN_PASSWORD: 'ReleaseTest2026!Only',
  AI_FORCE_STUB: '1', THROTTLE_DISABLED: '1', CORS_ORIGINS: 'http://localhost:3211',
  CF_FALLBACK_ORIGIN: 'origin.test.invalid', TRIAL_AI_CREDITS: '1000',
});
const mode = process.argv[2];
if (mode === 'api') require('../dist/main.js');
else {
  const ts = require('typescript');
  require.extensions['.ts'] = (m, f) => m._compile(ts.transpileModule(fs.readFileSync(f, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, experimentalDecorators: true, emitDecoratorMetadata: true, esModuleInterop: true, resolveJsonModule: true } }).outputText, f);
  if (mode === 'seed') require('../../../prisma/seed.ts');
  else if (mode === 'revisions') require('./commercial-revisions.e2e.ts');
  else throw Error('Allowed modes: api, seed, revisions. Fixed disposable database only.');
}
