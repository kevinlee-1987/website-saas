export function validateProductionEnvironment(
  env: Record<string, string | undefined>,
): string[] {
  if (env.NODE_ENV !== 'production') return [];
  const errors: string[] = [];
  const root = env.ROOT_DOMAIN?.trim().toLowerCase() ?? '';
  if (!root || root === 'localhost' || !root.includes('.')) {
    errors.push('ROOT_DOMAIN 必须是生产根域名，不能使用 localhost');
  }

  const origins = (env.CORS_ORIGINS ?? '').split(',').map((value) => value.trim()).filter(Boolean);
  if (
    origins.length === 0 ||
    origins.some((origin) => !origin.startsWith('https://') || origin.includes('localhost'))
  ) {
    errors.push('CORS_ORIGINS 生产环境必须全部使用 https 且不能包含 localhost');
  }
  if (!env.APP_PUBLIC_BASE?.startsWith('https://')) {
    errors.push('APP_PUBLIC_BASE 生产环境必须使用 https');
  }

  const platformPassword = env.PLATFORM_ADMIN_PASSWORD ?? '';
  if (
    platformPassword.length < 14 ||
    ['change-me', 'changeme', 'password', 'dev-only-change-me'].includes(platformPassword)
  ) {
    errors.push('PLATFORM_ADMIN_PASSWORD 必须是至少 14 位的生产密码');
  }

  if (
    !env.S3_ACCESS_KEY_ID ||
    !env.S3_SECRET_ACCESS_KEY ||
    !env.S3_BUCKET ||
    !env.S3_PUBLIC_BASE?.startsWith('https://')
  ) {
    errors.push('S3_* 生产环境必须配置持久对象存储与 HTTPS S3_PUBLIC_BASE');
  }
  if (!env.CF_API_TOKEN || !env.CF_ZONE_ID || !env.CF_FALLBACK_ORIGIN) {
    errors.push('CF_* 生产环境必须配置 Cloudflare for SaaS，禁止 stub');
  }
  if (!env.TRUST_PROXY?.trim()) {
    errors.push('TRUST_PROXY 生产环境必须按反向代理拓扑显式配置');
  }
  if ((env.METRICS_TOKEN ?? '').length < 32) {
    errors.push('METRICS_TOKEN 必须至少 32 位以保护内部监控端点');
  }
  if ((env.MFA_ENCRYPTION_KEY ?? '').length < 32) {
    errors.push('MFA_ENCRYPTION_KEY 必须至少 32 位以加密 TOTP 密钥');
  }
  if (!env.RESEND_API_KEY?.trim() || !env.EMAIL_FROM?.trim()) {
    errors.push('RESEND_API_KEY 与 EMAIL_FROM 生产环境必须配置，禁止邮件静默 stub');
  }
  if (!env.RELEASE_SHA?.trim()) {
    errors.push('RELEASE_SHA 必须标识当前发布版本');
  }
  if (env.AI_FORCE_STUB === '1') {
    errors.push('AI_FORCE_STUB 在 production 中必须关闭');
  }
  const aiProvider = (env.AI_PROVIDER ?? 'claude').trim().toLowerCase();
  const providerKeys: Record<string, string> = {
    claude: 'ANTHROPIC_API_KEY',
    openai: 'OPENAI_API_KEY',
    gemini: 'GEMINI_API_KEY',
  };
  const providerKey = providerKeys[aiProvider];
  if (!providerKey) {
    errors.push('AI_PROVIDER 必须是 claude、openai 或 gemini');
  } else if (!env[providerKey]?.trim()) {
    errors.push(`${providerKey} 生产环境必须配置，禁止静默回退到 AI stub`);
  }
  return errors;
}
