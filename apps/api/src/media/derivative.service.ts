import { Injectable, Logger } from '@nestjs/common';
import sharp from 'sharp';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from './storage.service';
import { UPLOADS_ROUTE } from './uploads.config';

// 派生图规格(节点 7.3)。统一转 WebP:体积比 JPEG/PNG 小 25–35%,浏览器覆盖率足够,
// 原图始终保留,派生失败不影响原图可用。
// 不放大:原图窄于目标宽度时按原宽输出(withoutEnlargement),避免糊图与无谓字节。
export const DERIVATIVE_SPECS = [
  { kind: 'THUMB' as const, width: 320, quality: 72 },
  { kind: 'MEDIUM' as const, width: 800, quality: 78 },
  { kind: 'LARGE' as const, width: 1600, quality: 80 },
];

// 转码上限:超大像素图会吃满内存(解压炸弹)。sharp 自身有 limitInputPixels,
// 这里再设一道显式上限,超限直接标 SKIPPED 而不是反复重试。
const MAX_INPUT_PIXELS = 50_000_000; // 5000 万像素

@Injectable()
export class DerivativeService {
  private readonly logger = new Logger(DerivativeService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  // 读图片元数据(上传时同步调用):拿到真实宽高,不再依赖前端自报。
  // 解析失败返回空对象 —— 元数据缺失不该挡住上传。
  async probe(buffer: Buffer): Promise<{ width?: number; height?: number }> {
    try {
      const meta = await sharp(buffer).metadata();
      return { width: meta.width, height: meta.height };
    } catch (e) {
      this.logger.warn(`图片元数据解析失败: ${String(e)}`);
      return {};
    }
  }

  // 任务执行体:为一张原图生成全部规格。幂等 —— 同 (assetId, kind) upsert 覆盖,
  // 重跑不产生重复行;失败抛出交由队列退避重试,重试耗尽由调用方标 FAILED。
  async generate(mediaAssetId: string): Promise<void> {
    const asset = await this.prisma.mediaAsset.findUnique({
      where: { id: mediaAssetId },
      select: {
        id: true,
        tenantId: true,
        url: true,
        storageKey: true,
        mimeType: true,
        size: true,
      },
    });
    if (!asset) {
      // 资源已被删除:任务无事可做,直接成功退出(不重试)。
      this.logger.warn(`派生图任务:媒体不存在 ${mediaAssetId}`);
      return;
    }
    if (!asset.mimeType.startsWith('image/')) {
      await this.setStatus(asset.id, 'SKIPPED');
      return;
    }

    const key = asset.storageKey ?? this.keyFromUrl(asset.url);
    if (!key) {
      this.logger.warn(`派生图任务:无法定位存储 key ${mediaAssetId}`);
      await this.setStatus(asset.id, 'FAILED');
      return;
    }

    const original = await this.storage.get(key);
    const meta = await sharp(original).metadata();
    const srcWidth = meta.width ?? 0;
    const srcHeight = meta.height ?? 0;

    // GIF 可能是动图,resize 会丢帧变静图 —— 跳过,前台仍用原图。
    if (meta.format === 'gif' && (meta.pages ?? 1) > 1) {
      await this.setStatus(asset.id, 'SKIPPED');
      return;
    }
    if (srcWidth * srcHeight > MAX_INPUT_PIXELS) {
      this.logger.warn(`派生图任务:像素数超限,跳过 ${mediaAssetId}`);
      await this.setStatus(asset.id, 'SKIPPED');
      return;
    }

    const baseKey = key.replace(/\.[^./]+$/, '');
    for (const spec of DERIVATIVE_SPECS) {
      const out = await sharp(original)
        .rotate() // 按 EXIF 摆正,避免竖拍照片派生后躺倒
        .resize({ width: spec.width, withoutEnlargement: true })
        .webp({ quality: spec.quality })
        .toBuffer({ resolveWithObject: true });

      const derivedKey = `${baseKey}-${spec.kind.toLowerCase()}.webp`;
      if (out.info.size > (asset.size ?? original.length)) {
        // 不生成比原图更大的派生图，同时保持上传时预留的空间上限。
        continue;
      }
      const url = await this.storage.put(derivedKey, out.data, 'image/webp');
      try {
        await this.prisma.mediaDerivative.upsert({
        where: { mediaAssetId_kind: { mediaAssetId: asset.id, kind: spec.kind } },
        create: {
          tenantId: asset.tenantId, // 派生行同样带租户,列表/删除一律按租户过滤
          mediaAssetId: asset.id,
          kind: spec.kind,
          url,
          storageKey: derivedKey,
          mimeType: 'image/webp',
          width: out.info.width,
          height: out.info.height,
          size: out.info.size,
        },
        update: {
          url,
          storageKey: derivedKey,
          mimeType: 'image/webp',
          width: out.info.width,
          height: out.info.height,
          size: out.info.size,
        },
        });
      } catch (error) {
        // 幂等重跑的旧对象不应因数据库短暂故障被删除；只清理本次新建对象。
        const existing = await this.prisma.mediaDerivative.findUnique({ where: { mediaAssetId_kind: { mediaAssetId: asset.id, kind: spec.kind } } });
        if (!existing) await this.storage.remove(derivedKey);
        throw error;
      }
    }

    // 顺带回填原图真实宽高(旧数据 / 前端漏传时补上)。
    await this.prisma.mediaAsset.update({
      where: { id: asset.id },
      data: {
        derivativeStatus: 'READY',
        ...(srcWidth ? { width: srcWidth } : {}),
        ...(srcHeight ? { height: srcHeight } : {}),
      },
    });
  }

  async setStatus(
    mediaAssetId: string,
    status: 'SKIPPED' | 'PENDING' | 'READY' | 'FAILED',
  ): Promise<void> {
    await this.prisma.mediaAsset
      .update({ where: { id: mediaAssetId }, data: { derivativeStatus: status } })
      .catch(() => {
        /* 资源可能已删除,状态回写失败无害 */
      });
  }

  // 旧数据没有 storageKey:从 url 反解。
  //   本地: /uploads/{tenantId}/{file}  →  {tenantId}/{file}
  //   云端: {S3_PUBLIC_BASE}/{key} 或 /{key}
  private keyFromUrl(url: string): string | null {
    if (url.startsWith(`${UPLOADS_ROUTE}/`)) {
      return url.slice(UPLOADS_ROUTE.length + 1);
    }
    const base = (process.env.S3_PUBLIC_BASE ?? '').replace(/\/+$/, '');
    if (base && url.startsWith(`${base}/`)) return url.slice(base.length + 1);
    if (url.startsWith('/')) return url.slice(1);
    return null;
  }
}
