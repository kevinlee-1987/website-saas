import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsString,
  Matches,
  MinLength,
} from 'class-validator';

export class CreateResellerDto {
  @IsString()
  @Matches(/^[a-z0-9-]{1,63}$/)
  slug!: string;

  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsEmail()
  ownerEmail!: string;

  @IsString()
  @MinLength(10)
  ownerPassword!: string;
}

export class UpdateResellerStatusDto {
  @IsIn(['ACTIVE', 'SUSPENDED'])
  status!: 'ACTIVE' | 'SUSPENDED';
}
