import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Achievement, AchievementFile } from '../achievements/achievement.entity';
import { AchievementsModule } from '../achievements/achievements.module';
import { GamificationModule } from '../gamification/gamification.module';
import { VerificationController } from './verification.controller';
import { VerificationService } from './verification.service';

@Module({
  imports: [TypeOrmModule.forFeature([Achievement, AchievementFile]), AchievementsModule, GamificationModule],
  controllers: [VerificationController],
  providers: [VerificationService],
})
export class VerificationModule {}
