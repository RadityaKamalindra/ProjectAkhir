import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Student } from '../students/student.entity';
import { GamificationController, PointRulesController } from './gamification.controller';
import { Badge, PointRule, PointTransaction, StudentBadge } from './gamification.entities';
import { GamificationService } from './gamification.service';

@Module({
  imports: [TypeOrmModule.forFeature([PointRule, PointTransaction, Badge, StudentBadge, Student])],
  controllers: [GamificationController, PointRulesController],
  providers: [GamificationService],
  exports: [GamificationService],
})
export class GamificationModule {}
