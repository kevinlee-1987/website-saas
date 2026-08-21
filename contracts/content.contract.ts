// contracts/content.contract.ts
// 搭站完整度:通用页面(Pages)+ 表单构建器(Forms)+ 提交收集。
// 归属:页面=D(content);表单=B(generalist);导航=A(并入 SiteDto headerNav/footerNav)。
// Phase 3 扩展契约,Commander 冻结。

import type { PublishStatus } from './shop.contract';
import type { BlockNode } from './blocks.contract';

// ---------- 通用页面 ----------
// 渲染模式:blocks=现有安全区块系统(默认);custom=整页自定义 HTML/CSS(受信运营方 ADMIN+)。
// custom 模式绕过 SiteShell 区块渲染,body 整页接管;内容经服务端消毒 + CSP script-src none。
export type PageRenderMode = 'blocks' | 'custom';

export interface PageDto {
  id: string;
  title: string;
  slug: string;
  content: string;          // markdown/html(区块未用时回退)
  blocks?: BlockNode[];      // 可视化区块(优先于 content 渲染)
  renderMode: PageRenderMode; // 必返;旧数据/新建缺省 'blocks'
  customHtml?: string;       // 仅 custom 模式;已消毒后的整页 body HTML(绑定模板时为模板生效内容)
  customCss?: string;        // 仅 custom 模式;已消毒后的 CSS
  customTemplateId?: string | null; // 当前绑定的可复用模板 id(供编辑器 picker 回显)
  status: PublishStatus;
  translations?: Record<string, Record<string, string>>; // { locale: {title,content} }
  publishedAt?: string;
  revisionVersion?: number;
  publishedRevisionVersion?: number;
  hasUnpublishedChanges?: boolean;
}
export interface UpsertPageDto {
  title: string;
  slug: string;             // ^[a-z0-9-]{1,80}$
  content: string;
  blocks?: BlockNode[];      // 可选;传则覆盖
  renderMode?: PageRenderMode; // 可选;缺省保持原值,新建缺省 'blocks'
  customHtml?: string;       // 可选;传则覆盖(写入前后端双消毒);ADMIN+ 方可写
  customCss?: string;        // 可选;传则覆盖(写入前后端双消毒);ADMIN+ 方可写
  customTemplateId?: string | null; // 可选;assign 可复用模板(published);null=解绑回退内联;ADMIN+ 方可写
}

// ---------- 可复用自定义模板(平台级共享;运营方建一份 assign 多租户,仿站量产) ----------
// 安全铁律:模板只存**纯 markup + data-sb-* 插槽占位,零租户数据**。租户数据一律经插槽在
// 渲染时按消费方租户注入 → 跨租户共享同一模板不泄漏任何东西。CRUD 限平台 SUPER_ADMIN,写入强制消毒。
export interface CustomTemplateDto {
  id: string;
  key: string;              // ^[a-z0-9-]{1,80}$ 稳定引用键
  name: string;
  customHtml: string;       // 已消毒的整页 body HTML(含 data-sb-* 插槽)
  customCss: string;        // 已消毒的 CSS
  isPublished: boolean;     // 平台上下架;未发布不可被 assign/渲染
  updatedAt: string;
}
export interface UpsertCustomTemplateDto {
  key: string;              // ^[a-z0-9-]{1,80}$
  name: string;
  customHtml: string;       // 写入前后端双消毒
  customCss: string;
}
export interface SetCustomTemplatePublishDto {
  isPublished: boolean;
}
// 租户端 picker 项(仅已发布模板;不含 html/css,零租户数据、精简传输)。
export interface PublishedCustomTemplateItem {
  id: string;
  key: string;
  name: string;
  updatedAt: string;
}
export interface SetPageStatusDto {
  status: PublishStatus;
  publishAt?: string;       // SCHEDULED 用
}

// 四类可发布内容共用一套版本历史。案例(portfolio)此前是唯一没有时间线的一类,
// 改错了只能手工找回 —— 与其余三类行为不一致本身就是个坑。
export type RevisionEntityType = 'page' | 'product' | 'post' | 'portfolio';
export interface ContentRevisionDto {
  id: string;
  entityType: RevisionEntityType;
  entityId: string;
  version: number;
  action: 'CREATE' | 'EDIT' | 'TRANSLATION' | 'BASELINE' | 'RESTORE';
  actorId?: string;
  restoredFromVersion?: number;
  snapshot?: Record<string, unknown>;
  createdAt: string;
}
export interface ContentRevisionDiffDto {
  from: number;
  to: number;
  changedFields: string[];
  before: Record<string, unknown>;
  after: Record<string, unknown>;
}

// ---------- 表单构建器 ----------
export type FormFieldType = 'text' | 'email' | 'tel' | 'textarea' | 'select';
export interface FormFieldDef {
  key: string;              // ^[a-zA-Z0-9_]{1,40}$
  label: string;
  type: FormFieldType;
  required?: boolean;
  options?: string[];       // select 用
}
export interface FormDto {
  id: string;
  name: string;
  slug: string;             // ^[a-z0-9-]{1,80}$
  fields: FormFieldDef[];
}
export interface UpsertFormDto {
  name: string;
  slug: string;
  fields: FormFieldDef[];   // 最多如 30 个字段
}
export interface SubmitFormDto {
  data: Record<string, string>; // { fieldKey: value }
}
export interface FormSubmissionDto {
  id: string;
  formId: string;
  data: Record<string, string>;
  createdAt: string;
}

// ---------- 路由约定 ----------
// 页面(D,EDITOR+ 管;公开读):
//   GET/POST/PATCH /admin/pages  /admin/pages/:id  PATCH /admin/pages/:id/status
//   GET /site/pages/:slug?lang=   (公开,仅 PUBLISHED;404 否则)
// 表单(B,EDITOR+ 管;公开提交,ADMIN+ 看提交):
//   GET/POST/PATCH /admin/forms   /admin/forms/:id
//   GET /admin/forms/:id/submissions   (ADMIN+)
//   GET  /site/forms/:slug         (公开,返字段定义供渲染)
//   POST /site/forms/:slug/submit  (公开,SubmitFormDto;限流防滥用;按字段定义校验)
// 导航(A):并入 PATCH /admin/site { headerNav?, footerNav? };runtime-config 带出。
