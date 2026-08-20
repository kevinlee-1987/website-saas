import { loadRootEnv } from './load-env';
import { validateProductionEnvironment } from './env.validation';

// 副作用模块:必须在任何读取 process.env 的模块(如 AuthModule)之前 import。
loadRootEnv();

// P0-1 fail-fast:JWT_SECRET 是伪造平台/租户 token 的唯一屏障,绝不允许弱默认。
// 缺失 / 过短(<32) / 已知占位值 → 启动期直接退出,杜绝带弱密钥上线。
const JWT_SECRET = process.env.JWT_SECRET;
const WEAK_SECRETS = new Set([
  'change-me-in-prod',
  'changeme',
  'secret',
  'jwt-secret',
]);
if (!JWT_SECRET || JWT_SECRET.length < 32 || WEAK_SECRETS.has(JWT_SECRET)) {
  throw new Error(
    'FATAL: JWT_SECRET 缺失或过弱。请在 .env 配置 >=32 字符的高强度随机值,例如:\n' +
      '  node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'base64url\'))"',
  );
}

const productionErrors = validateProductionEnvironment(process.env);
if (productionErrors.length > 0) {
  throw new Error(
    `FATAL: 生产环境配置不完整:\n- ${productionErrors.join('\n- ')}`,
  );
}
