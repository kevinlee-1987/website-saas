import { Module } from '@nestjs/common';
import { PortfolioService } from './portfolio.service';
import { AdminPortfolioController } from './admin-portfolio.controller';
import { SitePortfolioController } from './site-portfolio.controller';
import { MediaModule } from '../media/media.module';

// 案例 / 工程业绩模块(portfolio)。
// 依赖 MediaModule 取 SrcsetService(公开读回带封面 srcset)。
@Module({
  imports: [MediaModule],
  providers: [PortfolioService],
  controllers: [AdminPortfolioController, SitePortfolioController],
  exports: [PortfolioService],
})
export class PortfolioModule {}
