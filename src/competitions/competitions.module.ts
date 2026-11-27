import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Achievement } from '../achievements/achievement.entity';
import { Category } from '../categories/category.entity';
import { Registration } from '../registrations/registration.entity';
import { StudentInterest } from '../students/student-interest.entity';
import { Competition } from './competition.entity';
import { CompetitionsController, SavedCompetitionsController } from './competitions.controller';
import { CompetitionsService } from './competitions.service';
import { SavedCompetition } from './saved-competition.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Competition, SavedCompetition, Category, StudentInterest, Registration, Achievement])],
  controllers: [CompetitionsController, SavedCompetitionsController],
  providers: [CompetitionsService],
  exports: [CompetitionsService],
})
export class CompetitionsModule {}
