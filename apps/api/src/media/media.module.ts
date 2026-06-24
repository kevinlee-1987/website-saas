import { Module } from '@nestjs/common';
import { MediaService } from './media.service';
import { StorageService } from './storage.service';
import { MediaController } from './media.controller';

@Module({
  providers: [MediaService, StorageService],
  controllers: [MediaController],
  exports: [MediaService, StorageService],
})
export class MediaModule {}
