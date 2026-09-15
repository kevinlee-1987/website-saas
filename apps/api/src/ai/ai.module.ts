import { SiteTaskService } from './site-task.service';
import { Module } from '@nestjs/common';
import { AiGateway } from './ai.gateway';
import { AiService } from './ai.service';
import { AiFeaturesService } from './ai-features.service';
import { SiteGenService } from './site-gen.service';
import { TenantContextService } from './tenant-context.service';
import { AiReportService } from './ai-report.service';
import { TopupService } from './topup.service';
import { AppConfigService } from './app-config.service';
import { AgentService } from './agent.service';
import { AdminAiController } from './admin-ai.controller';
import { AdminAgentController } from './admin-agent.controller';
import { SiteChatController } from './site-chat.controller';
import { PlatformAiCreditsController } from './platform-ai-credits.controller';
import { PlatformAiConfigController } from './platform-ai-config.controller';
import { PlatformAiReportController } from './platform-ai-report.controller';
import { PlatformTopupController } from './platform-topup.controller';
import { ClaudeProvider } from './providers/claude.provider';
import { OpenaiProvider } from './providers/openai.provider';
import { GeminiProvider } from './providers/gemini.provider';
import { ProviderRegistry } from './providers/provider.registry';
import { PromptCache } from './prompt-cache';
import { AiSafetyService } from './safety';
import { AiTenantThrottlerGuard } from './ai-throttle.guard';
import { ShopModule } from '../shop/shop.module';
import { BlogModule } from '../blog/blog.module';
import { ThemeModule } from '../theme/theme.module';
import { MediaModule } from '../media/media.module';
import { PageModule } from '../page/page.module';

// AI 功能 + 计量/额度/账本网关(赢利层) + 可插拔多供应商 + 平台 API 配置(DB > env)。
// Commander 统一接线 app.module(本模块只导出 AiModule)。
@Module({
  // 跨模块复用各自 export 的 service(不复制其逻辑/不绕过其校验):
  //   ShopModule→ShopService、BlogModule→BlogService、ThemeModule→ThemeService、
  //   MediaModule→MediaService/StorageService、GeminiProvider→生图。
  imports: [ShopModule, BlogModule, ThemeModule, MediaModule, PageModule],
  providers: [
    AiGateway,
    AiService,
    AiFeaturesService,
    // 整站生成簇(一键整站 / 开通引导补个性化 / 向导三步);单向依赖 AiFeaturesService 的生图。
    SiteGenService,
    SiteTaskService,
    // 租户业务上下文快照(content/seo/topic/product_opt 注入用;只读隔离 + token 预算)。
    TenantContextService,
    // 赢利运营:用量/收入报表聚合(只读,聚合已有数据)。
    AiReportService,
    // 计量产品化:费率透明 + 充值申请闭环(线下付款,平台审批发放)。
    TopupService,
    // 平台 API 配置:供应商 key / 默认家 / 模型 / 计价(DB > env,5 秒缓存)。
    AppConfigService,
    // AI Agent 执行层:plan(消耗额度)→ 确认 → execute(二次校验复用 service)。
    AgentService,
    // 供应商层:三家实现 + 注册表(加 DeepSeek 等只需在此追加一个 provider 类)。
    ClaudeProvider,
    OpenaiProvider,
    GeminiProvider,
    ProviderRegistry,
    // 轻量进程内 prompt 缓存(LRU+TTL):纯文本生成相同输入秒回、跳过模型调用。
    PromptCache,
    // 安全收口:注入净化 / 输出审核(env-gated)/ 生图过滤 / PII 脱敏。
    AiSafetyService,
    // 贵端点按租户限流守卫(复用 throttler,改用 tenantId 作限流键)。
    AiTenantThrottlerGuard,
  ],
  controllers: [
    AdminAiController,
    AdminAgentController,
    SiteChatController,
    PlatformAiCreditsController,
    PlatformAiConfigController,
    PlatformAiReportController,
    PlatformTopupController,
  ],
  exports: [AiService, AiGateway, AppConfigService],
})
export class AiModule {}
