import { Global, Module } from '@nestjs/common';
import { JobQueueService } from './job-queue.service';
import { JobWorkerService } from './job-worker.service';
import { JobsController } from './jobs.controller';
import { CustomTemplateModule } from '../custom-template/custom-template.module';
import { MediaModule } from '../media/media.module';
import { GrowthModule } from '../growth/growth.module';

@Global()
@Module({ imports: [CustomTemplateModule, MediaModule, GrowthModule], providers: [JobQueueService, JobWorkerService], controllers: [JobsController], exports: [JobQueueService] })
export class JobsModule {}
