import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UpsertCustomTemplateDto, SetCustomTemplatePublishDto } from './dto';
import {
  sanitizeCustomHtml,
  sanitizeCustomCss,
} from '../page/custom-html.sanitizer';

// 可复用自定义模板服务。平台 SUPER_ADMIN CRUD;写入强制消毒(与 P0 custom 页同口径)。
// 铁律:模板只存纯 markup + data-sb-* 插槽,零租户数据 → 跨租户共享不泄漏。
@Injectable()
export class CustomTemplateService {
  constructor(private readonly prisma: PrismaService) {}

  // ---------- 平台(SUPER_ADMIN) ----------
  async list() {
    const rows = await this.prisma.customTemplate.findMany({
      orderBy: { updatedAt: 'desc' },
    });
    return rows.map((r) => this.toDto(r));
  }

  async get(id: string) {
    const row = await this.prisma.customTemplate.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('模板不存在');
    return this.toDto(row);
  }

  async create(dto: UpsertCustomTemplateDto) {
    try {
      const row = await this.prisma.customTemplate.create({
        data: {
          key: dto.key,
          name: dto.name,
          customHtml: sanitizeCustomHtml(dto.customHtml),
          customCss: sanitizeCustomCss(dto.customCss),
        },
      });
      return this.toDto(row);
    } catch (e) {
      this.handleUnique(e);
    }
  }

  async update(id: string, dto: UpsertCustomTemplateDto) {
    await this.assertExists(id);
    try {
      const row = await this.prisma.customTemplate.update({
        where: { id },
        data: {
          key: dto.key,
          name: dto.name,
          customHtml: sanitizeCustomHtml(dto.customHtml),
          customCss: sanitizeCustomCss(dto.customCss),
        },
      });
      return this.toDto(row);
    } catch (e) {
      this.handleUnique(e);
    }
  }

  async setPublish(id: string, dto: SetCustomTemplatePublishDto) {
    await this.assertExists(id);
    const row = await this.prisma.customTemplate.update({
      where: { id },
      data: { isPublished: dto.isPublished },
    });
    return this.toDto(row);
  }

  async remove(id: string) {
    await this.assertExists(id);
    // Page.customTemplateId onDelete: SetNull → 引用页自动解绑、回退内联,不级联删页。
    await this.prisma.customTemplate.delete({ where: { id } });
    return { deleted: true as const };
  }

  // ---------- 租户(ADMIN+):仅已发布,供页编辑器 picker ----------
  async listPublished() {
    const rows = await this.prisma.customTemplate.findMany({
      where: { isPublished: true },
      orderBy: { updatedAt: 'desc' },
      select: { id: true, key: true, name: true, updatedAt: true },
    });
    // 不回带 html/css(picker 只需 id/name);零租户数据本就安全,但精简传输。
    return rows.map((r) => ({
      id: r.id,
      key: r.key,
      name: r.name,
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  // ---------- 供 page.service 读路径:解析已发布模板的生效内容 ----------
  // 返回 { customHtml, customCss };模板不存在/未发布 → null(调用方回退内联)。
  async resolveEffective(
    templateId: string,
  ): Promise<{ customHtml: string; customCss: string } | null> {
    const row = await this.prisma.customTemplate.findUnique({
      where: { id: templateId },
      select: { customHtml: true, customCss: true, isPublished: true },
    });
    if (!row || !row.isPublished) return null;
    return { customHtml: row.customHtml, customCss: row.customCss };
  }

  private async assertExists(id: string) {
    const exists = await this.prisma.customTemplate.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!exists) throw new NotFoundException('模板不存在');
  }

  private handleUnique(e: unknown): never {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      throw new ConflictException('key 已存在(全局唯一)');
    }
    throw e as Error;
  }

  private toDto(r: {
    id: string;
    key: string;
    name: string;
    customHtml: string;
    customCss: string;
    isPublished: boolean;
    updatedAt: Date;
  }) {
    return {
      id: r.id,
      key: r.key,
      name: r.name,
      customHtml: sanitizeCustomHtml(r.customHtml), // 读出兜底再消毒
      customCss: sanitizeCustomCss(r.customCss),
      isPublished: r.isPublished,
      updatedAt: r.updatedAt.toISOString(),
    };
  }
}
