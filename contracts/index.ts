// 契约聚合入口。API 侧经 `contracts/dist` 消费(与 packages/seo 同一套做法:
// 编译出 .d.ts + .js,避免把 .ts 源码拉进 apps/api 的编译范围而改变 dist 目录结构)。
// web 侧走 tsconfig 的 `@contracts/*` 别名直接读源码,不经过 dist。
export * from './ai.contract';
export * from './b2b.contract';
export * from './blocks.contract';
export * from './blog.contract';
export * from './content.contract';
export * from './crm.contract';
export * from './i18n.contract';
export * from './portfolio.contract';
export * from './shop.contract';
export * from './site.contract';
export * from './tenant.contract';
export * from './theme.contract';
export * from './commercial-pricing';
export * from './plans';
export * from './signup.contract';
