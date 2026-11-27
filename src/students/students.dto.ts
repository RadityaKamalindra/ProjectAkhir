import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayUnique, IsArray, IsBoolean, IsEmail, IsEnum, IsInt, IsNotEmpty, IsOptional, IsString,
  IsUUID, IsUrl, Max, MaxLength, Min, ValidateNested,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { UserStatus } from '../common/enums';

export class UpdateProfileDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(60) nickname?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) bio?: string;
  @ApiPropertyOptional() @IsOptional() @IsUrl({ protocols: ['https'], require_protocol: true }) @MaxLength(500) avatarUrl?: string;
}

export class InterestItemDto {
  @ApiProperty() @IsUUID() categoryId: string;
  @ApiProperty({ minimum: 1, maximum: 5 }) @IsInt() @Min(1) @Max(5) weight: number;
}
export class SetInterestsDto {
  @ApiProperty({ type: [InterestItemDto] })
  @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => InterestItemDto)
  interests: InterestItemDto[];
}

export class SetVisibilityDto {
  @ApiProperty() @IsBoolean() isPublic: boolean;
}

export class AllowlistItemDto {
  @ApiProperty({ example: '1234567890' }) @IsString() @IsNotEmpty() @MaxLength(30)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value)) nis: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(120) fullName: string;
  @ApiProperty({ example: 'XI RPL 1' }) @IsString() @IsNotEmpty() @MaxLength(40) className: string;
  @ApiProperty({ example: 'nama_34jurusan@student.smktelkom-mlg.sch.id' })
  @IsEmail() @MaxLength(120) @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  schoolEmail: string;
}
export class ImportAllowlistDto {
  @ApiProperty({ type: [AllowlistItemDto] })
  @IsArray() @ArrayMaxSize(1000) @ValidateNested({ each: true }) @Type(() => AllowlistItemDto)
  students: AllowlistItemDto[];
}

export class UpdateStudentStatusDto {
  @ApiProperty({ enum: [UserStatus.ACTIVE, UserStatus.SUSPENDED] })
  @IsEnum([UserStatus.ACTIVE, UserStatus.SUSPENDED] as any) status: UserStatus;
}
