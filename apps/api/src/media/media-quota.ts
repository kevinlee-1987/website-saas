import { HttpException } from '@nestjs/common';

export const UNKNOWN_MEDIA_BYTES = 20 * 1024 * 1024;
export function mediaBudgetBytes(size: number | null | undefined, mimeType: string): number {
  const bytes = Number.isSafeInteger(size) && size! > 0 ? size! : UNKNOWN_MEDIA_BYTES;
  // 为三张派生图预留空间；派生管线保证单张不超过原图字节数。
  return bytes * (mimeType.startsWith('image/') ? 4 : 1);
}
export function mediaLimits(env: NodeJS.ProcessEnv = process.env) {
  const positive = (value: string | undefined, fallback: number) => {
    const n = Number(value); return Number.isSafeInteger(n) && n > 0 ? n : fallback;
  };
  return { bytes: positive(env.MEDIA_TENANT_MAX_BYTES, 1024 ** 3), count: positive(env.MEDIA_TENANT_MAX_FILES, 1000) };
}
export function assertMediaQuota(usedBytes: number, count: number, incoming: number, limits = mediaLimits()) {
  if (count >= limits.count || usedBytes + incoming > limits.bytes) {
    throw new HttpException({ code: 'MEDIA_QUOTA_EXCEEDED', message: '媒体空间或文件数已达上限，请联系服务人员调整配额', limitBytes: limits.bytes, limitFiles: limits.count }, 402);
  }
}
