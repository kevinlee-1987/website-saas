import { Module } from '@nestjs/common';
import { MediaService } from './media.service';
import { StorageService } from './storage.service';
import { MediaController } from './media.controller';
import { DerivativeService } from './derivative.service';
import { SrcsetService } from './srcset.service';

@Module({
  providers: [MediaService, StorageService, DerivativeService, SrcsetService],
  controllers: [MediaController],
  exports: [MediaService, StorageService, DerivativeService, SrcsetService],
})
export class MediaModule {}
