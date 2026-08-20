import 'reflect-metadata';
import './common/env.bootstrap';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import * as fs from 'fs';
import { AppModule } from './app.module';
import { UPLOADS_ROOT, UPLOADS_ROUTE } from './media/uploads.config';
import { AllExceptionsFilter } from './common/observability/all-exceptions.filter';
import { initSentry } from './common/observability/sentry';
import { PrismaService } from './prisma/prisma.service';

async function bootstrap() {
  // 错误上报(env 门控):设了 SENTRY_DSN 且装了 @sentry/node 才生效,否则 no-op。
  await initSentry();

  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.enableShutdownHooks();

  // 全局异常过滤器:5xx 记堆栈 + 上报,杜绝生产 500 静默丢失(响应体不变)。
  app.useGlobalFilters(new AllExceptionsFilter());

  // P0-2:helmet 安全响应头。crossOriginResourcePolicy 放宽到 cross-origin,
  // 否则 web(:3200)跨源加载 /uploads 图片会被默认 same-origin 策略挡掉。
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

  // 限流(ThrottlerGuard)按 req.ip 计桶:部署在反代(nginx/CDN)之后必须设 TRUST_PROXY,
  // 否则所有访客共享反代 IP 的同一个桶(公开询价 10/min 会被合法流量瞬间打满)。
  // 取值同 Express 'trust proxy':数字=信任的反代跳数(常用 1),或 'loopback' 等关键字。
  // 直连部署(本地开发)不设,避免客户端伪造 X-Forwarded-For 绕过限流。
  const trustProxy = process.env.TRUST_PROXY;
  if (trustProxy) {
    app.set('trust proxy', /^\d+$/.test(trustProxy) ? Number(trustProxy) : trustProxy);
  }

  // 注意:契约路由是裸路径(/auth/login、/admin/...、/platform/...、/site/...)
  // 不加 /api 全局前缀,否则前端对不上。

  // P1-5:CORS 收窄为白名单(逗号分隔的 CORS_ORIGINS,默认本地 web)。
  // 不再反射任意 Origin;无 Origin 头的同源/服务端请求(如 e2e)照常放行。
  const corsOrigins = (process.env.CORS_ORIGINS ?? 'http://localhost:3200')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const configuredOrigins = new Set(corsOrigins);
  const rootDomain = (process.env.ROOT_DOMAIN ?? 'localhost').toLowerCase();
  const prisma = app.get(PrismaService);

  const isAllowedOrigin = async (origin: string): Promise<boolean> => {
    if (configuredOrigins.has(origin)) return true;
    let parsed: URL;
    try {
      parsed = new URL(origin);
    } catch {
      return false;
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const hostname = parsed.hostname.toLowerCase();
    if (
      hostname === rootDomain ||
      hostname === `www.${rootDomain}` ||
      hostname.endsWith(`.${rootDomain}`)
    ) {
      return true;
    }
    const domain = await prisma.domain.findFirst({
      where: {
        hostname,
        status: 'ACTIVE',
        tenant: { status: { notIn: ['SUSPENDED', 'CANCELLED'] } },
      },
      select: { id: true },
    });
    return Boolean(domain);
  };

  app.enableCors({
    origin: (origin, callback) => {
      // Server-to-server and same-origin requests do not carry Origin.
      if (!origin) return callback(null, true);
      void isAllowedOrigin(origin)
        .then((allowed) => callback(null, allowed))
        .catch(() => callback(null, false));
    },
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: false,
      transform: true,
      transformOptions: { enableImplicitConversion: false },
    }),
  );

  // 静态暴露上传目录:/uploads/{tenantId}/{file}
  // P1-2 纵深防御:即便某天有可执行类型混入,也禁止其作为同源文档执行脚本。
  //   - CSP default-src 'none' + sandbox:文档上下文下无脚本/外链能力
  //   - Content-Disposition: attachment:直链导航触发下载而非内联渲染(<img> 嵌入不受影响,仍正常显示)
  //   - nosniff:禁止 MIME 嗅探重解释
  fs.mkdirSync(UPLOADS_ROOT, { recursive: true });
  app.useStaticAssets(UPLOADS_ROOT, {
    prefix: UPLOADS_ROUTE,
    setHeaders: (res) => {
      res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Disposition', 'attachment');
      // 节点 7.3:文件名是 UUID,内容永不原地改写(改图=新 key)→ 可安全长缓存 + immutable,
      // 让 CDN/浏览器彻底不再回源。删除媒体只是让 URL 404,不存在「旧内容被缓存住」的问题。
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    },
  });

  const port = Number(process.env.PORT ?? 3001);
  const host = process.env.HOST ?? '0.0.0.0';
  await app.listen(port, host);
  // eslint-disable-next-line no-console
  console.log(`API listening on http://${host}:${port}`);
}

bootstrap();
