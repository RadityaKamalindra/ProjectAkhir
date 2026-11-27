import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { AchievementRank, AchievementStatus, CompetitionLevel, VerificationDecision } from '../common/enums';
import { PaginationDto } from '../common/pagination';

export class PendingQueryDto extends PaginationDto {
  @ApiPropertyOptional({
    enum: [AchievementStatus.SUBMITTED, AchievementStatus.SCREENING, AchievementStatus.PENDING_PHYSICAL_VERIFICATION, AchievementStatus.NEEDS_REVISION, AchievementStatus.VERIFIED, AchievementStatus.REJECTED],
    description: 'Default: SUBMITTED, SCREENING, dan PENDING_PHYSICAL_VERIFICATION',
  })
  @IsOptional() @IsEnum(AchievementStatus) status?: AchievementStatus;
}

export class ScreeningDto {
  @ApiProperty({ enum: VerificationDecision, description: 'APPROVED = lanjut ke pemeriksaan fisik' })
  @IsEnum(VerificationDecision) decision: VerificationDecision;

  @ApiPropertyOptional({ description: 'Wajib bila REJECTED / REVISION (dicek di service)' })
  @IsOptional() @IsString() @MaxLength(1000)
  notes?: string;

  @ApiPropertyOptional({ enum: CompetitionLevel, description: 'Koreksi tingkat sesuai sertifikat (dicatat di audit log)' })
  @IsOptional() @IsEnum(CompetitionLevel) achievementLevel?: CompetitionLevel;

  @ApiPropertyOptional({ enum: AchievementRank, description: 'Koreksi peringkat sesuai sertifikat (dicatat di audit log)' })
  @IsOptional() @IsEnum(AchievementRank) rank?: AchievementRank;
}

export class PhysicalVerificationDto {
  @ApiProperty({ enum: [VerificationDecision.APPROVED, VerificationDecision.REVISION], description: 'APPROVED = sertifikat asli diperiksa & sah. Untuk menolak gunakan endpoint reject.' })
  @IsIn([VerificationDecision.APPROVED, VerificationDecision.REVISION]) decision: VerificationDecision;

  @ApiPropertyOptional({ description: 'Wajib bila REVISION (dicek di service)' })
  @IsOptional() @IsString() @MaxLength(1000)
  notes?: string;
}

export class ApproveDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}

export class RejectDto {
  @ApiProperty({ description: 'Alasan penolakan (wajib)' }) @IsString() @IsNotEmpty() @MaxLength(1000) reason: string;
}
