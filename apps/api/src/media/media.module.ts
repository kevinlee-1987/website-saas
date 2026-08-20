import { Module } from '@nestjs/common';
import { MediaService } from './media.service';
import { StorageService } from './storage.service';
import { MediaController } from './media.controller';
import { DerivativeService } from './derivative.service';

@Module({
  providers: [MediaService, StorageService, DerivativeService],
  controllers: [MediaController],
  exports: [MediaService, StorageService, DerivativeService],
})
export class MediaModule {}
