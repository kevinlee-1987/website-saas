import {
  IsArray,
  IsObject,
  IsOptional,
  IsString,
  IsNotEmpty,
  Matches,
  MaxLength,
} from 'class-validator';

// slug 进 URL/渲染,必须白名单(对齐 contract: ^[a-z0-9-]{1,80}$),防换行注入。
export const FORM_SLUG_RE = /^[a-z0-9-]{1,80}$/;
// 字段 key(对齐 contract: ^[a-zA-Z0-9_]{1,40}$)
export const FIELD_KEY_RE = /^[a-zA-Z0-9_]{1,40}$/;

export const FORM_FIELD_TYPES = ['text', 'email', 'tel', 'textarea', 'select'] as const;
export type FormFieldType = (typeof FORM_FIELD_TYPES)[number];

// fields 是结构化嵌套,逐项细则(数量/key/type/label/options)在 service 里强校验,
// 这里只保证顶层形态,DTO 不做深校验避免 class-validator 嵌套规则与 service 重复/分叉。
export class UpsertFormDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name!: string;

  @IsString()
  @IsNotEmpty()
  @Matches(FORM_SLUG_RE, { message: 'slug 不符合白名单 ^[a-z0-9-]{1,80}$' })
  slug!: string;

  @IsArray()
  fields!: unknown[];
}

export class SubmitFormDto {
  // data 是 { fieldKey: value };具体按该 form 的 fields 定义在 service 校验。
  @IsObject()
  data!: Record<string, unknown>;
}
