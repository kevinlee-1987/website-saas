import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

// 服务端密文信封:用于存储「泄露即等同批量数据泄露」的长期凭证。
//
// 格式与 MfaService 内部实现一致(v1.iv.tag.data / AES-256-GCM),密钥也复用
// MFA_ENCRYPTION_KEY —— 它已在生产 fail-fast 里要求 ≥32 位,不必再引入新配置项。
// 抽成独立模块是因为 GSC 的 refresh token 有同样的保密要求:
// 它能长期换取访问**所有客户**搜索数据的权限。
//
// 注意:这里刻意不复用 MfaService 的私有方法,以免为了共享代码去改动
// 已通过 15/15 e2e 的 MFA 链路;两者格式相同,后续可安全合并。
const VERSION = 'v1';

function key(): Buffer {
  const material = process.env.MFA_ENCRYPTION_KEY || process.env.JWT_SECRET || '';
  return createHash('sha256').update(material).digest();
}

export function sealSecret(value: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return [
    VERSION,
    iv.toString('base64url'),
    cipher.getAuthTag().toString('base64url'),
    encrypted.toString('base64url'),
  ].join('.');
}

// 解不开一律抛错,绝不返回空串 —— 静默失败会让调用方拿着空 token 去请求,
// 报出来的错误将与真正的原因(密钥变了/数据被篡改)毫无关系。
export function openSecret(sealed: string): string {
  const [version, iv, tag, encrypted] = (sealed ?? '').split('.');
  if (version !== VERSION || !iv || !tag || !encrypted) {
    throw new Error('密文格式无效(可能是明文写入或版本不匹配)');
  }
  const decipher = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64url'));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([
    decipher.update(Buffer.from(encrypted, 'base64url')),
    decipher.final(),
  ]).toString('utf8');
}
