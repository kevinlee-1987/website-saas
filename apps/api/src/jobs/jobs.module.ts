import { Global, Module } from '@nestjs/common';
import { JobQueueService } from './job-queue.service';
import { JobWorkerService } from './job-worker.service';
import { JobsController } from './jobs.controller';
import { CustomTemplateModule } from '../custom-template/custom-template.module';
import { MediaModule } from '../media/media.module';
import { GrowthModule } from '../growth/growth.module';
import { JobHandlerRegistry } from './job-handler.registry';

@Global()
@Module({ imports: [CustomTemplateModule, MediaModule, GrowthModule], providers: [JobQueueService, JobWorkerService, JobHandlerRegistry], controllers: [JobsController], exports: [JobQueueService, JobHandlerRegistry] })
export class JobsModule {}
