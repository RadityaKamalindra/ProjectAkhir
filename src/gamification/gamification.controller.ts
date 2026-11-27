import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Roles } from '../common/decorators';
import { UserRole } from '../common/enums';
import { ResponseMessage } from '../common/interceptors/response.interceptor';
import { PaginationDto } from '../common/pagination';
import { AuthUser } from '../common/types';
import { CreatePointRuleDto, UpdatePointRuleDto } from './gamification.dto';
import { GamificationService } from './gamification.service';

@ApiTags('Gamification')
@ApiBearerAuth()
@Controller()
export class GamificationController {
  constructor(private service: GamificationService) {}

  @Get('leaderboard') @ApiOperation({ summary: 'Leaderboard EXP (butuh login; tanpa NIS/email)' })
  leaderboard(@CurrentUser() u: AuthUser, @Query() q: PaginationDto) { return this.service.leaderboard(q, u.studentId); }

  @Get('badges') @ApiOperation({ summary: 'Daftar semua badge' })
  badges() { return this.service.allBadges(); }

  @Get('students/me/points') @Roles(UserRole.STUDENT) @ApiOperation({ summary: 'EXP dan level saya' })
  points(@CurrentUser() u: AuthUser) { return this.service.myPoints(u.studentId!); }

  @Get('students/me/points/history') @Roles(UserRole.STUDENT) @ApiOperation({ summary: 'Riwayat EXP saya' })
  history(@CurrentUser() u: AuthUser, @Query() q: PaginationDto) { return this.service.history(u.studentId!, q); }

  @Get('students/me/badges') @Roles(UserRole.STUDENT) @ApiOperation({ summary: 'Badge milik saya' })
  myBadges(@CurrentUser() u: AuthUser) { return this.service.myBadges(u.studentId!); }
}

@ApiTags('Admin - Point Rules')
@ApiBearerAuth()
@Roles(UserRole.ADMIN)
@Controller('admin/point-rules')
export class PointRulesController {
  constructor(private service: GamificationService) {}

  @Get() @ApiOperation({ summary: 'Daftar aturan EXP' })
  list() { return this.service.listRules(); }

  @Post() @ResponseMessage('Aturan EXP dibuat') @ApiOperation({ summary: 'Buat aturan EXP' })
  create(@CurrentUser() u: AuthUser, @Body() dto: CreatePointRuleDto) { return this.service.createRule(u.id, dto); }

  @Patch(':id') @ApiOperation({ summary: 'Ubah aturan EXP' })
  update(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePointRuleDto) { return this.service.updateRule(u.id, id, dto); }
}
