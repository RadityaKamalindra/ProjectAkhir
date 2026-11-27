import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean, IsDate, IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, IsUrl, Max, MaxLength, Min,
} from 'class-validator';
import { CompetitionLevel, CompetitionMode, CompetitionStatus, CompetitionType } from '../common/enums';
import { PaginationDto } from '../common/pagination';

const urlOpts = { protocols: ['http', 'https'], require_protocol: true };

export class CreateCompetitionDto {
  @ApiProperty() @IsUUID() categoryId: string;
  @ApiProperty({ example: 'Olimpiade Informatika Nasional' }) @IsString() @IsNotEmpty() @MaxLength(200) title: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(5000) description: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(150) organizer: string;
  @ApiProperty({ enum: CompetitionLevel }) @IsEnum(CompetitionLevel) competitionLevel: CompetitionLevel;
  @ApiProperty({ enum: CompetitionType }) @IsEnum(CompetitionType) competitionType: CompetitionType;
  @ApiPropertyOptional({ default: 1 }) @IsOptional() @IsInt() @Min(1) @Max(20) minTeamSize?: number;
  @ApiPropertyOptional({ default: 1 }) @IsOptional() @IsInt() @Min(1) @Max(20) maxTeamSize?: number;
  @ApiProperty({ enum: CompetitionMode }) @IsEnum(CompetitionMode) mode: CompetitionMode;
  @ApiProperty({ description: 'Tautan pendaftaran di website penyelenggara' }) @IsUrl(urlOpts) @MaxLength(1000) registrationUrl: string;
  @ApiPropertyOptional() @IsOptional() @IsUrl(urlOpts) @MaxLength(1000) sourceUrl?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Date) @IsDate() registrationStart?: Date;
  @ApiProperty() @Type(() => Date) @IsDate() registrationDeadline: Date;
  @ApiPropertyOptional() @IsOptional() @Type(() => Date) @IsDate() eventDate?: Date;
  @ApiPropertyOptional({ enum: CompetitionStatus, default: 'DRAFT' }) @IsOptional() @IsEnum(CompetitionStatus) status?: CompetitionStatus;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() adminReviewed?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() officialLink?: boolean;
}

export class UpdateCompetitionDto extends PartialType(CreateCompetitionDto) {}

const toBool = ({ value }: { value: any }) => (value === 'true' || value === true ? true : value === 'false' || value === false ? false : value);

export class ListCompetitionsDto extends PaginationDto {
  @ApiPropertyOptional({ description: 'Cari judul / penyelenggara' }) @IsOptional() @IsString() @MaxLength(80) q?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() categoryId?: string;
  @ApiPropertyOptional({ enum: CompetitionLevel }) @IsOptional() @IsEnum(CompetitionLevel) level?: CompetitionLevel;
  @ApiPropertyOptional({ enum: CompetitionMode }) @IsOptional() @IsEnum(CompetitionMode) mode?: CompetitionMode;
  @ApiPropertyOptional({ enum: CompetitionType }) @IsOptional() @IsEnum(CompetitionType) type?: CompetitionType;
  @ApiPropertyOptional({ description: 'Deadline pendaftaran sesudah tanggal ini' }) @IsOptional() @Type(() => Date) @IsDate() deadlineFrom?: Date;
  @ApiPropertyOptional({ description: 'Deadline pendaftaran sebelum tanggal ini' }) @IsOptional() @Type(() => Date) @IsDate() deadlineTo?: Date;
  @ApiPropertyOptional({ description: 'Hanya yang pendaftarannya masih dibuka' }) @IsOptional() @Transform(toBool) @IsBoolean() openOnly?: boolean;
  @ApiPropertyOptional({ enum: ['deadline', 'newest'], default: 'deadline' }) @IsOptional() @IsEnum(['deadline', 'newest']) sort?: 'deadline' | 'newest';
  @ApiPropertyOptional({ enum: CompetitionStatus, description: 'Hanya berlaku untuk Admin' }) @IsOptional() @IsEnum(CompetitionStatus) status?: CompetitionStatus;
}

export class RecommendQueryDto {
  @ApiPropertyOptional({ default: 10, maximum: 30 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(30) limit: number = 10;
}

export class DeadlinesQueryDto {
  @ApiPropertyOptional({ default: 30, maximum: 180 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(180) days: number = 30;
}

export class SaveCompetitionDto {
  @ApiProperty() @IsUUID() competitionId: string;
}
