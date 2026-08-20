import { IsIn, IsInt, IsOptional, IsString, Max, Min, MinLength } from 'class-validator';
export class EnqueueJobDto {
  @IsIn(['maintenance.noop','maintenance.fail']) type!: string;
  @IsString() @MinLength(8) idempotencyKey!: string;
  @IsOptional() @IsInt() @Min(1) @Max(10) maxAttempts?: number;
}
