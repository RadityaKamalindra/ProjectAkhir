import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { RegistrationStatus } from '../common/enums';
import { PaginationDto } from '../common/pagination';

export class CreateRegistrationDto {
  @ApiProperty() @IsUUID() competitionId: string;
  @ApiPropertyOptional({ description: 'Wajib untuk kompetisi TEAM' }) @IsOptional() @IsUUID() teamId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}
export class UpdateRegistrationStatusDto {
  @ApiProperty({ enum: RegistrationStatus }) @IsEnum(RegistrationStatus) status: RegistrationStatus;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}
export class AdminRegistrationsQueryDto extends PaginationDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() competitionId?: string;
  @ApiPropertyOptional({ enum: RegistrationStatus }) @IsOptional() @IsEnum(RegistrationStatus) status?: RegistrationStatus;
}
