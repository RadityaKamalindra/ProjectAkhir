import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Competition } from '../competitions/competition.entity';
import { Team, TeamMember } from '../teams/team.entity';
import { Achievement, AchievementFile, AchievementMember, AchievementVerification } from './achievement.entity';
import { AchievementsController, StudentAchievementsController } from './achievements.controller';
import { AchievementsService } from './achievements.service';

@Module({
  imports: [TypeOrmModule.forFeature([Achievement, AchievementMember, AchievementFile, AchievementVerification, Competition, Team, TeamMember])],
  controllers: [AchievementsController, StudentAchievementsController],
  providers: [AchievementsService],
  exports: [AchievementsService, TypeOrmModule],
})
export class AchievementsModule {}
