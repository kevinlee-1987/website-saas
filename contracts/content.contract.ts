// contracts/content.contract.ts
// 搭站完整度:通用页面(Pages)+ 表单构建器(Forms)+ 提交收集。
// 归属:页面=D(content);表单=B(generalist);导航=A(并入 SiteDto headerNav/footerNav)。
// Phase 3 扩展契约,Commander 冻结。

import type { PublishStatus } from './shop.contract';
import type { BlockNode } from './blocks.contract';

// ---------- 通用页面 ----------
export interface PageDto {
  id: string;
  title: string;
  slug: string;
  content: string;          // markdown/html(区块未用时回退)
  blocks?: BlockNode[];      // 可视化区块(优先于 content 渲染)
  status: PublishStatus;
  translations?: Record<string, Record<string, string>>; // { locale: {title,content} }
  publishedAt?: string;
}
export interface UpsertPageDto {
  title: string;
  slug: string;             // ^[a-z0-9-]{1,80}$
  content: string;
  blocks?: BlockNode[];      // 可选;传则覆盖
}
export interface SetPageStatusDto {
  status: PublishStatus;
  publishAt?: string;       // SCHEDULED 用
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
