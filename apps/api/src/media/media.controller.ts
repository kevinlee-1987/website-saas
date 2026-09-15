import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { randomUUID } from 'crypto';
import { extname } from 'path';
import { MediaService } from './media.service';
import { StorageService } from './storage.service';
import { DerivativeService } from './derivative.service';
import { JobQueueService } from '../jobs/job-queue.service';
import { CreateMediaDto, UploadMediaFieldsDto } from './dto';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { TenantRoleGuard } from '../common/tenant-role.guard';
import { CurrentTenant, TenantRoles } from '../common/decorators';
import type { TenantContext } from '../common/contract.types';

// P1-2:移除 SVG 支持。SVG 可内嵌 <script>,经 /uploads 同源托管直链访问会执行,
// 是存储型 XSS 向量;光栅图无此风险。/uploads 静态响应另加硬化头纵深防御(见 main.ts)。
const ALLOWED_IMAGE_MIME = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/avif',
]);
const ALLOWED_IMAGE_EXT = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.avif',
]);

// 文档类:产品规格书 / 资料下载。仅放行 PDF + Office(docx/xlsx),
// 仍拒绝 SVG / 可执行 / 未知类型。/uploads 静态响应对非图片强制 attachment 下载(见 main.ts),
// 不内联执行,纵深防御。MIME 与扩展名必须配对,防伪造扩展名绕过。
const ALLOWED_DOC: Array<{ mime: string; ext: string }> = [
  { mime: 'application/pdf', ext: '.pdf' },
  {
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ext: '.docx',
  },
  {
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ext: '.xlsx',
  },
];

// 文档单独上限 20MB(图片沿用 10MB);拦截器按最大值放行,逐类二次校验大小。
const IMAGE_MAX_BYTES = 10 * 1024 * 1024;
const DOC_MAX_BYTES = 20 * 1024 * 1024;

type FileKind = 'image' | 'doc';

// 判定文件类别(MIME + 扩展名必须配对)。不匹配任何白名单 → null(拒绝)。
function classifyFile(mimetype: string, ext: string): FileKind | null {
  if (ALLOWED_IMAGE_MIME.has(mimetype) && ALLOWED_IMAGE_EXT.has(ext)) {
    return 'image';
  }
  if (ALLOWED_DOC.some((d) => d.mime === mimetype && d.ext === ext)) {
    return 'doc';
  }
  return null;
}

@Controller('admin/media')
@UseGuards(JwtAuthGuard, TenantRoleGuard)
export class MediaController {
  constructor(
    private readonly media: MediaService,
    private readonly storage: StorageService,
    private readonly derivatives: DerivativeService,
    private readonly jobs: JobQueueService,
  ) {}

  @Get()
  @TenantRoles('EDITOR')
  list(@CurrentTenant() ctx: TenantContext) {
    return this.media.list(ctx);
  }

  // 上传文件 (multipart) + 元数据回写。EDITOR+。
  @Post()
  @TenantRoles('EDITOR')
  @UseInterceptors(
    FileInterceptor('file', {
      // 内存暂存:再由 StorageService 写到 R2(配了凭证)或本地磁盘(回退)。
      storage: memoryStorage(),
      // 拦截器层用文档上限(20MB)放行,图片的 10MB 在 handler 内二次收口。
      limits: { fileSize: DOC_MAX_BYTES },
      fileFilter: (_req, file, cb) => {
        const ext = extname(file.originalname).toLowerCase();
        if (!classifyFile(file.mimetype, ext)) {
          return cb(new BadRequestException('不支持的文件类型'), false);
        }
        cb(null, true);
      },
    }),
  )
  async upload(
    @CurrentTenant() ctx: TenantContext,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() body: UploadMediaFieldsDto & Partial<CreateMediaDto>,
  ) {
    // 路线 A:带文件上传 → 对象存储(R2)或本地回退;key 强制带 tenantId 前缀做隔离。
    if (file) {
      const ext = extname(file.originalname).toLowerCase();
      const kind = classifyFile(file.mimetype, ext);
      if (!kind) throw new BadRequestException('不支持的文件类型');
      // 逐类大小收口:图片 10MB,文档 20MB(拦截器仅按最大值放行)。
      const maxBytes = kind === 'image' ? IMAGE_MAX_BYTES : DOC_MAX_BYTES;
      if (file.size > maxBytes) {
        throw new BadRequestException(
          kind === 'image' ? '图片超出大小上限(<=10MB)' : '文档超出大小上限(<=20MB)',
        );
      }
      const key = `${ctx.tenantId}/${randomUUID()}${ext}`;

      // 节点 7.3:图片的真实宽高由服务端解码得出,不再信前端自报(错值会让前台布局抖动)。
      const probed =
        kind === 'image' ? await this.derivatives.probe(file.buffer) : {};
      const url = await this.storage.put(key, file.buffer, file.mimetype);
      let asset;
      try {
        asset = await this.media.create(ctx, {
        url,
        storageKey: key,
        mimeType: file.mimetype,
        size: file.size,
        alt: body.alt,
        width: probed.width ?? body.width,
        height: probed.height ?? body.height,
        });
      } catch (error) {
        await this.storage.remove(key);
        throw error;
      }

      // 转码放后台队列:上传响应不等待(大图转三档要数百毫秒到数秒)。
      // idempotencyKey 绑定资源 id → 重复入队自动去重;失败走队列退避重试。
      if (kind === 'image') {
        await this.jobs.enqueue({
          type: 'media.derivatives',
          payload: { mediaAssetId: asset.id },
          idempotencyKey: `media.derivatives:${asset.id}`,
          tenantId: ctx.tenantId,
          maxAttempts: 3,
        });
      }
      return asset;
    }

    // 路线 B:纯元数据回写(无文件,前端已有 url)
    if (body.url && body.mimeType) {
      return this.media.create(ctx, {
        url: body.url,
        mimeType: body.mimeType,
        width: body.width,
        height: body.height,
        alt: body.alt,
        size: body.size,
      });
    }

    throw new BadRequestException('需上传文件或提供 url + mimeType');
  }
}
