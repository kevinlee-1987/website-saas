import { Injectable, Logger } from '@nestjs/common';
import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
} from '@aws-sdk/client-s3';
import * as fs from 'fs';
import { dirname, join } from 'path';
import { UPLOADS_ROOT, UPLOADS_ROUTE } from './uploads.config';

// 媒体对象存储:任意 S3 兼容服务(Cloudflare R2 / AWS S3 / DigitalOcean Spaces /
// Backblaze B2 / Vultr / Linode / 自建 MinIO / 阿里 OSS / 腾讯 COS 等)。
// 配齐 S3_* 凭证 → 用对象存储;否则回退本地磁盘(本地/CI)。endpoint 可配,故不锁定厂商。
//
// 各家 endpoint 示例:
//   Cloudflare R2 :  https://<accountid>.r2.cloudflarestorage.com   (region=auto)
//   AWS S3        :  留空(SDK 默认),设 S3_REGION,如 us-east-1
//   DO Spaces     :  https://<region>.digitaloceanspaces.com
//   Backblaze B2  :  https://s3.<region>.backblazeb2.com
//   自建 MinIO    :  https://minio.你的域 + S3_FORCE_PATH_STYLE=1
@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly endpoint = process.env.S3_ENDPOINT ?? '';
  private readonly region = process.env.S3_REGION ?? 'auto';
  private readonly accessKeyId = process.env.S3_ACCESS_KEY_ID ?? '';
  private readonly secretAccessKey = process.env.S3_SECRET_ACCESS_KEY ?? '';
  private readonly bucket = process.env.S3_BUCKET ?? '';
  private readonly publicBase = (process.env.S3_PUBLIC_BASE ?? '').replace(
    /\/+$/,
    '',
  );
  private readonly forcePathStyle = process.env.S3_FORCE_PATH_STYLE === '1';
  private readonly client: S3Client | null = null;

  // 凭证 + 桶齐全即启用对象存储(endpoint 对 AWS S3 可空,其余厂商必填)。
  get isCloud(): boolean {
    return !!(this.accessKeyId && this.secretAccessKey && this.bucket);
  }

  constructor() {
    if (this.isCloud) {
      this.client = new S3Client({
        region: this.region,
        ...(this.endpoint ? { endpoint: this.endpoint } : {}),
        forcePathStyle: this.forcePathStyle,
        credentials: {
          accessKeyId: this.accessKeyId,
          secretAccessKey: this.secretAccessKey,
        },
      });
      this.logger.log(
        `媒体存储后端:S3 兼容对象存储(${this.endpoint || 'AWS S3'}, bucket=${this.bucket})`,
      );
    } else {
      this.logger.log('媒体存储后端:本地磁盘(未配 S3_*,本地/开发模式)');
    }
  }

  // key 形如 {tenantId}/{uuid}.{ext}。返回可公开访问的 url。
  async put(key: string, body: Buffer, contentType: string): Promise<string> {
    if (this.isCloud && this.client) {
      await this.client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Body: body,
          ContentType: contentType,
        }),
      );
      // 公开 url 走 S3_PUBLIC_BASE(自定义域名 / CDN);未配则返相对 key 占位(提示需配公开域)。
      return this.publicBase ? `${this.publicBase}/${key}` : `/${key}`;
    }
    // 本地回退:写入 uploads/{key},经 /uploads 静态暴露(已带安全响应头)。
    const full = join(UPLOADS_ROOT, key);
    fs.mkdirSync(dirname(full), { recursive: true });
    fs.writeFileSync(full, body);
    return `${UPLOADS_ROUTE}/${key}`;
  }

  // 回读原始字节(派生图管线用)。key 与 put() 同一套:{tenantId}/{uuid}.{ext}。
  // 找不到对象 → 抛错,由任务队列按退避重试;不静默返回空 Buffer。
  async get(key: string): Promise<Buffer> {
    if (this.isCloud && this.client) {
      const out = await this.client.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: key }),
      );
      const body = out.Body as unknown as AsyncIterable<Uint8Array> | undefined;
      if (!body) throw new Error(`对象存储读取为空: ${key}`);
      const chunks: Uint8Array[] = [];
      for await (const chunk of body) chunks.push(chunk);
      return Buffer.concat(chunks);
    }
    return fs.promises.readFile(join(UPLOADS_ROOT, key));
  }

  async remove(key: string): Promise<void> {
    if (this.isCloud && this.client) {
      try {
        await this.client.send(
          new DeleteObjectCommand({ Bucket: this.bucket, Key: key }),
        );
      } catch (e) {
        this.logger.warn(`对象存储删除失败 ${key}: ${String(e)}`);
      }
      return;
    }
    try {
      fs.unlinkSync(join(UPLOADS_ROOT, key));
    } catch {
      /* 本地文件不存在,忽略 */
    }
  }
}
