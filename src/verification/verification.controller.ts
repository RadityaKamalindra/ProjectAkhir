import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Roles } from '../common/decorators';
import { UserRole } from '../common/enums';
import { AuthUser } from '../common/types';
import { ApproveDto, PendingQueryDto, PhysicalVerificationDto, RejectDto, ScreeningDto } from './verification.dto';
import { VerificationService } from './verification.service';

/** Satu sisi admin: admin yang sama melakukan screening dan verifikasi fisik. */
@ApiTags('Admin - Verification')
@ApiBearerAuth()
@Roles(UserRole.ADMIN)
@Controller('admin/achievements')
export class VerificationController {
  constructor(private service: VerificationService) {}

  @Get('pending') @ApiOperation({ summary: 'Antrean pengajuan (SUBMITTED / SCREENING / PENDING_PHYSICAL_VERIFICATION)' })
  pending(@Query() q: PendingQueryDto) { return this.service.queue(q); }

  @Get(':id') @ApiOperation({ summary: 'Detail pengajuan untuk pemeriksa (termasuk peringatan hash file duplikat)' })
  detail(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.service.detail(u, id); }

  @Patch(':id/screening') @ApiOperation({ summary: 'Pemeriksaan awal. APPROVED → PENDING_PHYSICAL_VERIFICATION. Tidak memberi EXP.' })
  screening(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ScreeningDto) { return this.service.screening(u, id, dto); }

  @Post(':id/physical-verification') @HttpCode(200) @ApiOperation({ summary: 'Catat pemeriksaan sertifikat asli (identitas admin + waktu dicatat). Tidak memberi EXP.' })
  physical(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PhysicalVerificationDto) { return this.service.physical(u, id, dto); }

  @Post(':id/approve') @HttpCode(200) @ApiOperation({ summary: 'Sahkan prestasi → VERIFIED, EXP dihitung server dalam satu transaksi' })
  approve(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ApproveDto) { return this.service.approve(u, id, dto); }

  @Post(':id/reject') @HttpCode(200) @ApiOperation({ summary: 'Tolak pengajuan (alasan wajib)' })
  reject(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RejectDto) { return this.service.reject(u, id, dto); }
}
