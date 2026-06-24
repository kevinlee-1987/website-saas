import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { MediaAssetDto, TenantContext } from '../common/contract.types';

export interface CreateMediaInput {
  url: string;
  mimeType: string;
  width?: number;
  height?: number;
  alt?: string;
  size?: number;
}

@Injectable()
export class MediaService {
  constructor(private readonly prisma: PrismaService) {}

  async list(ctx: TenantContext): Promise<MediaAssetDto[]> {
    const assets = await this.prisma.mediaAsset.findMany({
      where: { tenantId: ctx.tenantId },
      orderBy: { createdAt: 'desc' },
    });
    return assets.map((a) => this.toDto(a));
  }

  async create(ctx: TenantContext, input: CreateMediaInput): Promise<MediaAssetDto> {
    const asset = await this.prisma.mediaAsset.create({
      data: {
        tenantId: ctx.tenantId, // 强制租户隔离
        url: input.url,
        mimeType: input.mimeType,
        width: input.width ?? null,
        height: input.height ?? null,
        alt: input.alt ?? null,
        size: input.size ?? null,
      },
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
    };
  }
}
