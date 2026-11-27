import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import { AchievementRank, AchievementStatus, CompetitionLevel } from '../common/enums';
import { PaginationDto } from '../common/pagination';

export class CreateAchievementDto {
  @ApiPropertyOptional({ description: 'Kompetisi yang ada di CompeteHub (opsional untuk lomba di luar katalog)' })
  @IsOptional() @IsUUID() competitionId?: string;

  @ApiPropertyOptional({ description: 'Wajib untuk kompetisi bertipe TEAM; hanya ketua tim yang boleh mengajukan' })
  @IsOptional() @IsUUID() teamId?: string;

  @ApiProperty({ example: 'Juara 1 Lomba Web Development' }) @IsString() @IsNotEmpty() @MaxLength(200) title: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(150) organizer?: string;
  @ApiProperty({ enum: AchievementRank }) @IsEnum(AchievementRank) rank: AchievementRank;

  @ApiPropertyOptional({ enum: CompetitionLevel, description: 'Wajib bila tanpa competitionId. Bila ada competitionId, level mengikuti kompetisi.' })
  @IsOptional() @IsEnum(CompetitionLevel) achievementLevel?: CompetitionLevel;

  @ApiProperty({ example: 2026 }) @IsInt() @Min(2000) @Max(2100) achievementYear: number;
}

export class UpdateAchievementDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @IsNotEmpty() @MaxLength(200) title?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(150) organizer?: string;
  @ApiPropertyOptional({ enum: AchievementRank }) @IsOptional() @IsEnum(AchievementRank) rank?: AchievementRank;
  @ApiPropertyOptional({ enum: CompetitionLevel }) @IsOptional() @IsEnum(CompetitionLevel) achievementLevel?: CompetitionLevel;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(2000) @Max(2100) achievementYear?: number;
}

export class MyAchievementsQueryDto extends PaginationDto {
  @ApiPropertyOptional({ enum: AchievementStatus }) @IsOptional() @IsEnum(AchievementStatus) status?: AchievementStatus;
}
