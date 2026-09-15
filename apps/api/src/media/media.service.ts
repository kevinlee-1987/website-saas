import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { MediaAssetDto, TenantContext } from '../common/contract.types';
import { assertMediaQuota, mediaBudgetBytes } from './media-quota';

export interface CreateMediaInput {
  url: string;
  mimeType: string;
  width?: number;
  height?: number;
  alt?: string;
  size?: number;
  storageKey?: string;
}

@Injectable()
export class MediaService {
  constructor(private readonly prisma: PrismaService) {}

  async list(ctx: TenantContext): Promise<MediaAssetDto[]> {
    const assets = await this.prisma.mediaAsset.findMany({
      where: { tenantId: ctx.tenantId },
      orderBy: { createdAt: 'desc' },
      // 派生图同租户过滤是冗余的(外键已锁死),但保持「查询一律带 tenantId」的统一姿势。
      include: {
        derivatives: {
          where: { tenantId: ctx.tenantId },
          orderBy: { width: 'asc' },
        },
      },
    });
    return assets.map((a) => this.toDto(a));
  }

  async create(ctx: TenantContext, input: CreateMediaInput): Promise<MediaAssetDto> {
    const asset = await this.prisma.$transaction(async (tx) => {
      // 同租户串行检查并创建，避免并发上传各自读取旧用量。
      const tenants = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "Tenant" WHERE id = ${ctx.tenantId} FOR UPDATE`;
      if (!tenants.length) throw new NotFoundException('Workspace 不存在');
      const rows = await tx.mediaAsset.findMany({ where: { tenantId: ctx.tenantId }, select: { size: true, mimeType: true } });
      assertMediaQuota(rows.reduce((sum, row) => sum + mediaBudgetBytes(row.size, row.mimeType), 0), rows.length, mediaBudgetBytes(input.size, input.mimeType));
      return tx.mediaAsset.create({
      data: {
        tenantId: ctx.tenantId, // 强制租户隔离
        url: input.url,
        mimeType: input.mimeType,
        width: input.width ?? null,
        height: input.height ?? null,
        alt: input.alt ?? null,
        size: input.size ?? null,
        storageKey: input.storageKey ?? null,
        // 图片进派生管线(任务异步转码);非图片直接 SKIPPED。
        derivativeStatus: input.mimeType.startsWith('image/') ? 'PENDING' : 'SKIPPED',
      },
      });
    });
    return this.toDto(asset);
  }

  private toDto(a: any): MediaAssetDto {
    return {
      id: a.id,
      url: a.url,
      mimeType: a.mimeType,
      width: a.width ?? undefined,
      height: a.height ?? undefined,
      alt: a.alt ?? undefined,
      size: a.size ?? undefined,
      derivativeStatus: a.derivativeStatus ?? undefined,
      derivatives: Array.isArray(a.derivatives) && a.derivatives.length
        ? a.derivatives.map((d: any) => ({
            kind: d.kind,
            url: d.url,
            width: d.width,
            height: d.height,
            size: d.size,
            mimeType: d.mimeType,
          }))
        : undefined,
    };
  }
}
