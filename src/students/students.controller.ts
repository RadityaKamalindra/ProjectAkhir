import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { CurrentUser, Roles } from '../common/decorators';
import { UserRole } from '../common/enums';
import { ResponseMessage } from '../common/interceptors/response.interceptor';
import { PaginationDto } from '../common/pagination';
import { AuthUser } from '../common/types';
import { ImportAllowlistDto, SetInterestsDto, SetVisibilityDto, UpdateProfileDto, UpdateStudentStatusDto } from './students.dto';
import { StudentsService } from './students.service';

class SearchDto extends PaginationDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(60) search?: string;
}

@ApiTags('Student')
@ApiBearerAuth()
@Roles(UserRole.STUDENT)
@Controller('students/me')
export class StudentsController {
  constructor(private service: StudentsService) {}

  @Get() @ApiOperation({ summary: 'Profil saya' })
  me(@CurrentUser() u: AuthUser) { return this.service.me(u.studentId); }

  @Patch() @ApiOperation({ summary: 'Perbarui profil (nickname, bio, avatar)' })
  update(@CurrentUser() u: AuthUser, @Body() dto: UpdateProfileDto) { return this.service.updateMe(u.studentId, dto); }

  @Get('interests') @ApiOperation({ summary: 'Minat saya' })
  interests(@CurrentUser() u: AuthUser) { return this.service.getInterests(u.studentId); }

  @Put('interests') @ApiOperation({ summary: 'Ganti seluruh daftar minat' })
  setInterests(@CurrentUser() u: AuthUser, @Body() dto: SetInterestsDto) { return this.service.setInterests(u.studentId, dto.interests); }

  @Patch('visibility') @ApiOperation({ summary: 'Aktif/nonaktifkan Passport publik (default privat)' })
  visibility(@CurrentUser() u: AuthUser, @Body() dto: SetVisibilityDto) { return this.service.setVisibility(u.studentId, dto.isPublic); }
}

@ApiTags('Admin - Students')
@ApiBearerAuth()
@Roles(UserRole.ADMIN)
@Controller('admin')
export class AdminStudentsController {
  constructor(private service: StudentsService) {}

  @Post('allowlist/import') @ResponseMessage('Allowlist diimpor')
  @ApiOperation({ summary: 'Impor daftar siswa resmi (NIS + email sekolah). Data yang sudah ada dilewati.' })
  import(@CurrentUser() u: AuthUser, @Body() dto: ImportAllowlistDto) { return this.service.importAllowlist(u.id, dto); }

  @Get('allowlist') @ApiOperation({ summary: 'Lihat allowlist' })
  allowlist(@Query() q: SearchDto) { return this.service.listAllowlist(q); }

  @Get('students') @ApiOperation({ summary: 'Daftar akun siswa aktif' })
  students(@Query() q: SearchDto) { return this.service.listStudents(q); }

  @Patch('students/:id/status') @ApiOperation({ summary: 'Aktifkan / suspend akun siswa' })
  status(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateStudentStatusDto) {
    return this.service.setAccountStatus(u.id, id, dto.status);
  }
}
