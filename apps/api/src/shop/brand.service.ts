import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { TenantContext } from '../common/contract.types';
import { UpsertBrandDto } from './dto';
import type { BrandDto } from './shop.types';
import { sanitizeImageUrl } from './images-sanitize';
import { isUniqueViolation, toBrandDto } from './shop.mappers';

// 品牌子域:租户内 CRUD(slug 唯一)。删除品牌时,关联产品的 brandId 经 schema 的 SetNull 自动解绑。
@Injectable()
export class BrandService {
  constructor(private readonly prisma: PrismaService) {}

  async list(ctx: TenantContext): Promise<BrandDto[]> {
    const brands = await this.prisma.brand.findMany({
      where: { tenantId: ctx.tenantId },
      orderBy: { name: 'asc' },
    });
    return brands.map((b) => toBrandDto(b));
  }

  async create(ctx: TenantContext, dto: UpsertBrandDto): Promise<BrandDto> {
    try {
      const created = await this.prisma.brand.create({
        data: {
          tenantId: ctx.tenantId,
          name: dto.name,
          slug: dto.slug,
          logo: dto.logo ? (sanitizeImageUrl(dto.logo) ?? null) : null,
          description: dto.description ?? null,
        },
      });
      return toBrandDto(created);
    } catch (e) {
      if (isUniqueViolation(e)) throw new ConflictException('品牌 slug 在该租户内已存在');
      throw e;
    }
  }

  async update(ctx: TenantContext, id: string, dto: UpsertBrandDto): Promise<BrandDto> {
    const exist = await this.prisma.brand.findFirst({
      where: { id, tenantId: ctx.tenantId },
      select: { id: true },
    });
    if (!exist) throw new NotFoundException('品牌不存在');
    try {
      const updated = await this.prisma.brand.update({
        where: { id },
        data: {
          name: dto.name,
          slug: dto.slug,
          logo: dto.logo ? (sanitizeImageUrl(dto.logo) ?? null) : null,
          description: dto.description ?? null,
        },
      });
      return toBrandDto(updated);
    } catch (e) {
      if (isUniqueViolation(e)) throw new ConflictException('品牌 slug 在该租户内已存在');
      throw e;
    }
  }

  async remove(ctx: TenantContext, id: string): Promise<{ id: string }> {
    const exist = await this.prisma.brand.findFirst({
      where: { id, tenantId: ctx.tenantId },
      select: { id: true },
    });
    if (!exist) throw new NotFoundException('品牌不存在');
    await this.prisma.brand.delete({ where: { id } }); // 产品 brandId 经 SetNull 解绑
    return { id };
  }
}
