import { IsBoolean, IsString, MaxLength, Matches } from 'class-validator';

// 可复用自定义模板 DTO。key 作稳定引用键(白名单);html/css 写入前 service 消毒。
const KEY_RE = /^[a-z0-9-]{1,80}$/;

export class UpsertCustomTemplateDto {
  @IsString()
  @Matches(KEY_RE, { message: 'key 仅允许小写字母、数字、连字符(<=80)' })
  key!: string;

  @IsString()
  @MaxLength(200)
  name!: string;

  @IsString()
  @MaxLength(512000)
  customHtml!: string;

  @IsString()
  @MaxLength(256000)
  customCss!: string;
}

export class SetCustomTemplatePublishDto {
  @IsBoolean()
  isPublished!: boolean;
}
