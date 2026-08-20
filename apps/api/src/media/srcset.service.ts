import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

// 公开前台的响应式图片(节点 7.3):把「原图 url」映射为「派生图 srcset」。
//
// 产品/文章里存的是图片 url 字符串(可能来自媒体库,也可能是外链),所以按 url 反查
// 本租户的 MediaAsset:
//   - 查询恒带 tenantId → 别的租户的同名 url 不会被借用;
//   - 只取 derivativeStatus=READY 的,避免把还没转好的地址塞进 srcset 变成 404;
//   - 外链图(不在媒体库)自然查不到 → 无 srcset,前台回退用原图。
@Injectable()
export class SrcsetService {
  constructor(private readonly prisma: PrismaService) {}

  // 批量:一次查询解决一页产品的所有图,避免 N+1。
  async forUrls(
    tenantId: string,
    urls: (string | undefined | null)[],
  ): Promise<Map<string, string>> {
    const unique = [...new Set(urls.filter((u): u is string => !!u))];
    if (!unique.length) return new Map();

    const assets = await this.prisma.mediaAsset.findMany({
      where: { tenantId, url: { in: unique }, derivativeStatus: 'READY' },
      select: {
        url: true,
        derivatives: { select: { url: true, width: true }, orderBy: { width: 'asc' } },
      },
    });

    const out = new Map<string, string>();
    for (const asset of assets) {
      if (!asset.derivatives.length) continue;
      out.set(
        asset.url,
        asset.derivatives.map((d) => `${d.url} ${d.width}w`).join(', '),
      );
    }
    return out;
  }

  // 单图便捷用法(文章封面等)。
  async forUrl(tenantId: string, url?: string | null): Promise<string | undefined> {
    if (!url) return undefined;
    const map = await this.forUrls(tenantId, [url]);
    return map.get(url);
  }
}
