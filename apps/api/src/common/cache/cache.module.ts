import { Global, Module } from '@nestjs/common';
import { CacheService } from './cache.service';
import { CdnPurgeService } from './cdn-purge.service';
import { PublicCacheInterceptor } from './public-cache.interceptor';
import { WriteInvalidateInterceptor } from './write-invalidate.interceptor';

// 公开读缓存(节点 7.3)。@Global:业务模块无需 import 即可注入 CacheService
// 做发布失效,公开读控制器直接 @UseInterceptors(PublicCacheInterceptor)。
@Global()
@Module({
  providers: [
    CacheService,
    CdnPurgeService,
    PublicCacheInterceptor,
    WriteInvalidateInterceptor,
  ],
  exports: [
    CacheService,
    CdnPurgeService,
    PublicCacheInterceptor,
    WriteInvalidateInterceptor,
  ],
})
export class CacheModule {}
