import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';
import { AchievementRank, CompetitionLevel } from '../common/enums';

export class CreatePointRuleDto {
  @ApiProperty({ enum: CompetitionLevel }) @IsEnum(CompetitionLevel) competitionLevel: CompetitionLevel;
  @ApiProperty({ enum: AchievementRank }) @IsEnum(AchievementRank) achievementRank: AchievementRank;
  @ApiProperty({ minimum: 0, maximum: 10000 }) @IsInt() @Min(0) @Max(10000) expAmount: number;
  @ApiPropertyOptional({ default: true }) @IsOptional() @IsBoolean() isActive?: boolean;
}
export class UpdatePointRuleDto {
  @ApiPropertyOptional({ minimum: 0, maximum: 10000 }) @IsOptional() @IsInt() @Min(0) @Max(10000) expAmount?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}
