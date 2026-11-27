import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { CurrentUser, Roles } from '../common/decorators';
import { RegistrationStatus, UserRole } from '../common/enums';
import { ResponseMessage } from '../common/interceptors/response.interceptor';
import { PaginationDto } from '../common/pagination';
import { AuthUser } from '../common/types';
import { AdminRegistrationsQueryDto, CreateRegistrationDto, UpdateRegistrationStatusDto } from './registrations.dto';
import { RegistrationsService } from './registrations.service';

class MyRegsQuery extends PaginationDto {
  @ApiPropertyOptional({ enum: RegistrationStatus }) @IsOptional() @IsEnum(RegistrationStatus) status?: RegistrationStatus;
}

@ApiTags('Registration Tracker')
@ApiBearerAuth()
@Roles(UserRole.STUDENT)
@Controller('registrations')
export class RegistrationsController {
  constructor(private service: RegistrationsService) {}

  @Post() @ResponseMessage('Tracker dibuat')
  @ApiOperation({ summary: 'Mulai melacak kompetisi (status awal INTERESTED). Pendaftaran resmi tetap di website penyelenggara.' })
  create(@CurrentUser() u: AuthUser, @Body() dto: CreateRegistrationDto) { return this.service.create(u.studentId!, dto); }

  @Get('my') @ApiOperation({ summary: 'Tracker saya' })
  mine(@CurrentUser() u: AuthUser, @Query() q: MyRegsQuery) { return this.service.mine(u.studentId!, q, q.status); }

  @Get(':id') @ApiOperation({ summary: 'Detail tracker + riwayat status (pemilik)' })
  one(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.service.getOne(u.studentId!, id); }

  @Patch(':id/status') @ApiOperation({ summary: 'Ubah status partisipasi (pencatatan mandiri siswa)' })
  status(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateRegistrationStatusDto) {
    return this.service.updateStatus(u.studentId!, id, dto);
  }
}

@ApiTags('Admin - Registrations')
@ApiBearerAuth()
@Roles(UserRole.ADMIN)
@Controller('admin/registrations')
export class AdminRegistrationsController {
  constructor(private service: RegistrationsService) {}

  @Get() @ApiOperation({ summary: 'Pantau partisipasi siswa' })
  list(@Query() q: AdminRegistrationsQueryDto) { return this.service.adminList(q); }
}
