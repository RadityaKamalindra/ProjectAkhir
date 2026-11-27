import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Roles } from '../common/decorators';
import { UserRole } from '../common/enums';
import { ResponseMessage } from '../common/interceptors/response.interceptor';
import { AuthUser } from '../common/types';
import { CreateTeamDto, InviteMemberDto, RespondInviteDto } from './teams.dto';
import { TeamsService } from './teams.service';

@ApiTags('Teams')
@ApiBearerAuth()
@Roles(UserRole.STUDENT)
@Controller('teams')
export class TeamsController {
  constructor(private service: TeamsService) {}

  @Post() @ResponseMessage('Tim dibuat') @ApiOperation({ summary: 'Buat tim untuk kompetisi bertipe TEAM (pembuat = ketua)' })
  create(@CurrentUser() u: AuthUser, @Body() dto: CreateTeamDto) { return this.service.create(u.studentId!, dto); }

  @Get('my') @ApiOperation({ summary: 'Tim dan undangan saya' })
  mine(@CurrentUser() u: AuthUser) { return this.service.mine(u.studentId!); }

  @Get(':id') @ApiOperation({ summary: 'Detail tim (hanya anggota/undangan)' })
  one(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.service.getOne(u.studentId!, id); }

  @Post(':id/invite') @ApiOperation({ summary: 'Undang anggota via NIS (ketua)' })
  invite(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: InviteMemberDto) { return this.service.invite(u.studentId!, id, dto.studentNumber); }

  @Post(':id/respond') @HttpCode(200) @ApiOperation({ summary: 'Terima / tolak undangan' })
  respond(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RespondInviteDto) { return this.service.respond(u.studentId!, id, dto.accept); }

  @Delete(':id/members/:studentId') @HttpCode(200) @ApiOperation({ summary: 'Keluarkan anggota (ketua) atau keluar sendiri' })
  removeMember(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('studentId', ParseUUIDPipe) sid: string) { return this.service.removeMember(u.studentId!, id, sid); }

  @Delete(':id') @HttpCode(200) @ApiOperation({ summary: 'Hapus tim (ketua)' })
  remove(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.service.remove(u.studentId!, id); }
}
