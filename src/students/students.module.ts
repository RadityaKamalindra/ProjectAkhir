import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Category } from '../categories/category.entity';
import { User } from '../users/user.entity';
import { StudentAllowlist } from './student-allowlist.entity';
import { StudentInterest } from './student-interest.entity';
import { Student } from './student.entity';
import { AdminStudentsController, StudentsController } from './students.controller';
import { StudentsService } from './students.service';

@Global()
@Module({
  imports: [TypeOrmModule.forFeature([Student, StudentInterest, StudentAllowlist, User, Category])],
  controllers: [StudentsController, AdminStudentsController],
  providers: [StudentsService],
  exports: [TypeOrmModule, StudentsService],
})
export class StudentsModule {}
