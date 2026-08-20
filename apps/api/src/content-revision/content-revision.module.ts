import { Global, Module } from '@nestjs/common';
import { ContentRevisionController } from './content-revision.controller';
import { ContentRevisionService } from './content-revision.service';

@Global()
@Module({ providers: [ContentRevisionService], controllers: [ContentRevisionController], exports: [ContentRevisionService] })
export class ContentRevisionModule {}
