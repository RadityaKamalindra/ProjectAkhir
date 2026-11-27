import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Achievement } from '../achievements/achievement.entity';
import { StudentBadge } from '../gamification/gamification.entities';
import { Student } from '../students/student.entity';
import { PublicController } from './public.controller';

@Module({ imports: [TypeOrmModule.forFeature([Student, Achievement, StudentBadge])], controllers: [PublicController] })
export class PublicModule {}
