import { IsString, Matches } from 'class-validator';

// FQDN 校验:1~63 字符的标签,点分,至少二级,TLD >=2 字母。
// 拒绝带协议(http://)、路径(/...)、端口、通配、下划线、前后点/连字符。
const FQDN_RE =
  /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

export class CreateDomainDto {
  @IsString()
  @Matches(FQDN_RE, {
    message: 'hostname 必须是合法 FQDN(如 www.acme.com,不含协议/路径/端口)',
  })
  hostname!: string;
}

export { FQDN_RE };
