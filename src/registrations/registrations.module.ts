import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Competition } from '../competitions/competition.entity';
import { Team, TeamMember } from '../teams/team.entity';
import { AdminRegistrationsController, RegistrationsController } from './registrations.controller';
import { Registration, RegistrationStatusHistory } from './registration.entity';
import { RegistrationsService } from './registrations.service';

@Module({
  imports: [TypeOrmModule.forFeature([Registration, RegistrationStatusHistory, Competition, Team, TeamMember])],
  controllers: [RegistrationsController, AdminRegistrationsController],
  providers: [RegistrationsService],
})
export class RegistrationsModule {}
