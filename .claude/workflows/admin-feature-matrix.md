# 后台功能矩阵 (两层后台 — 平台总控 + 租户子后台)

> 补充到 site-builder-saas.md 的 Phase 1,明确每块后台界面归谁。
> 关键原则:后台 = 前端界面 (Next.js Expert) + 后端 API (各 NestJS Expert)。
> 后台界面统一由 Sub-agent C 实现外壳与页面,数据接口由对应后端 agent 提供。

---

## 第 1 层 · 平台总控后台 (路由 /platform,仅 PlatformAdmin 可登)

| 功能 | 后端 API 归属 | 前端界面归属 |
|------|--------------|-------------|
| 租户列表 / 开通 / 封禁 / 改套餐 | Sub-agent A (tenant 模块扩 platform 控制器) | Sub-agent C |
| 模板上下架 (Template.isPublished) | Sub-agent A (theme 模块) | Sub-agent C |
| 平台计费 / 用量概览 (MVP 可先做只读看板) | Sub-agent A | Sub-agent C |

平台后台用独立 RBAC (PlatformRole),与租户 RBAC 完全隔离,不共享登录态。

---

## 第 2 层 · 租户子后台 (路由 /admin,登录后按 tenant 作用域)

| 功能模块 | 后端 API 归属 | 前端界面归属 | 权限门槛 (TenantRole) |
|---------|--------------|-------------|----------------------|
| 仪表盘 (站点/内容/询价概览) | 各模块聚合 | Sub-agent C | VIEWER+ |
| **站点 & 主题**: 选模板 / 换肤 / 编辑主题 token / 绑定域名 | Sub-agent A | Sub-agent C | ADMIN+ |
| **文章发布**: 列表/编辑器/草稿/定时/发布/分类/标签 | Sub-agent D | Sub-agent C | EDITOR+ |
| **产品发布**: 列表/编辑/变体/MOQ/交期/上下架 | Sub-agent B | Sub-agent C | EDITOR+ |
| **SEO 配置**: 每篇文章/产品的 SeoMeta + 站点级 sitemap/robots | Sub-agent D | Sub-agent C | EDITOR+ |
| **媒体库**: 上传/管理/alt 文本 | Sub-agent A (media 模块) | Sub-agent C | EDITOR+ |
| **B2B 询价/订单**: 收询价/出报价/转订单/状态流转 | Sub-agent B | Sub-agent C | ADMIN+ |
| **成员管理**: 邀请/改角色 | Sub-agent A (membership) | Sub-agent C | OWNER |

---

## 对 Phase 1 fan-out 的影响 (重要)

Sub-agent C (Next.js) 的工作量因两层后台显著变大,拆成两个子目录并行推进:
- `apps/web/platform/**` — 平台总控后台
- `apps/web/admin/**` — 租户子后台 (功能更多,优先级更高)
- `apps/web/site/**` — 对外站点 (商店前台 + 博客前台,套主题渲染)

建议执行顺序 (省配额,先验证主链路再铺量):
1. 先跑 A + C(租户/主题/媒体后端 + 租户子后台外壳)→ 验证「登录→选模板→换肤」通
2. 再放 B + D(商店 + 博客/SEO 后端及对应后台页)
3. 平台总控后台放最后,MVP 阶段可先做租户开通/封禁/模板上下架三个最小功能

---

## SeoMeta 设计说明 (给 Sub-agent D)
- 产品和文章共用同一张 SeoMeta 表 (1:1 可选关联),后台 SEO 配置面板复用同一组件
- 必含字段:metaTitle / metaDesc / ogImage / canonical / noIndex / jsonLd / hreflang
- hreflang 是为了防你在 elandmake.com 踩过的多语言重复收录坑,MVP 就预留好结构
- 站点级 sitemap.xml 由 packages/seo 生成器聚合该租户所有 PUBLISHED 的 post + product
