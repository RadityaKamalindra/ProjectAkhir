import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Roles } from '../common/decorators';
import { UserRole } from '../common/enums';
import { ResponseMessage } from '../common/interceptors/response.interceptor';
import { PaginationDto } from '../common/pagination';
import { AuthUser } from '../common/types';
import { CompetitionsService } from './competitions.service';
import {
  CreateCompetitionDto, DeadlinesQueryDto, ListCompetitionsDto, RecommendQueryDto, SaveCompetitionDto, UpdateCompetitionDto,
} from './competitions.dto';

@ApiTags('Competitions')
@ApiBearerAuth()
@Controller('competitions')
export class CompetitionsController {
  constructor(private service: CompetitionsService) {}

  @Get() @ApiOperation({ summary: 'Daftar kompetisi (pagination + filter). Siswa hanya melihat PUBLISHED.' })
  list(@CurrentUser() u: AuthUser, @Query() q: ListCompetitionsDto) { return this.service.list(u, q); }

  // Rute statis harus diletakkan sebelum ':id'
  @Get('recommended') @Roles(UserRole.STUDENT)
  @ApiOperation({ summary: 'Rekomendasi kompetisi (Weighted Matching Score)' })
  recommended(@CurrentUser() u: AuthUser, @Query() q: RecommendQueryDto) { return this.service.recommend(u.studentId!, q.limit); }

  @Get('deadlines/mine') @Roles(UserRole.STUDENT)
  @ApiOperation({ summary: 'Deadline mendatang dari kompetisi yang saya simpan/lacak (penanda H-7/H-3/H-1)' })
  deadlines(@CurrentUser() u: AuthUser, @Query() q: DeadlinesQueryDto) { return this.service.myDeadlines(u.studentId!, q.days); }

  @Get(':id') @ApiOperation({ summary: 'Detail kompetisi' })
  one(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.service.findOneFor(u, id); }

  @Post() @Roles(UserRole.ADMIN) @ResponseMessage('Kompetisi dibuat')
  @ApiOperation({ summary: 'Buat kompetisi (Admin)' })
  create(@CurrentUser() u: AuthUser, @Body() dto: CreateCompetitionDto) { return this.service.create(u, dto); }

  @Patch(':id') @Roles(UserRole.ADMIN) @ApiOperation({ summary: 'Perbarui kompetisi (Admin)' })
  update(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCompetitionDto) { return this.service.update(u, id, dto); }

  @Delete(':id') @Roles(UserRole.ADMIN) @HttpCode(200)
  @ApiOperation({ summary: 'Arsipkan kompetisi (soft delete, data tidak dihapus)' })
  archive(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.service.archive(u, id); }
}

@ApiTags('Saved Competitions')
@ApiBearerAuth()
@Roles(UserRole.STUDENT)
@Controller('saved-competitions')
export class SavedCompetitionsController {
  constructor(private service: CompetitionsService) {}

  @Post() @ResponseMessage('Kompetisi disimpan') @ApiOperation({ summary: 'Simpan kompetisi' })
  save(@CurrentUser() u: AuthUser, @Body() dto: SaveCompetitionDto) { return this.service.save(u.studentId!, dto.competitionId); }

  @Get() @ApiOperation({ summary: 'Daftar bookmark saya' })
  list(@CurrentUser() u: AuthUser, @Query() q: PaginationDto) { return this.service.listSaved(u.studentId!, q); }

  @Delete(':id') @HttpCode(200) @ApiOperation({ summary: 'Hapus bookmark' })
  remove(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.service.unsave(u.studentId!, id); }
}
