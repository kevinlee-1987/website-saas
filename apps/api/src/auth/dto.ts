import { IsEmail, IsNotEmpty, IsString, Matches, MinLength } from 'class-validator';

export class LoginDto {
  @IsEmail()
  email!: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(1)
  password!: string;
}

// 自助改密(平台 / 租户通用,登录态)。旧密码不限长(登录态校验),新密码 >=10。
export class ChangePasswordDto {
  @IsString()
  @MinLength(1)
  oldPassword!: string;

  @IsString()
  @MinLength(10)
  newPassword!: string;
}

export class MfaSetupDto {
  @IsString()
  @MinLength(1)
  password!: string;
}

export class MfaCodeDto {
  @IsString()
  @Matches(/^(?:\d{6}|[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4})$/i)
  code!: string;
}

export class MfaDisableDto extends MfaCodeDto {
  @IsString()
  @MinLength(1)
  password!: string;
}

export class MfaVerifyDto extends MfaCodeDto {
  @IsString()
  @MinLength(20)
  challengeToken!: string;
}
