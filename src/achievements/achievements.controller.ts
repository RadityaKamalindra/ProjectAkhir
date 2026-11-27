import {
  Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, Res,
  UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { memoryStorage } from 'multer';
import { CurrentUser, Roles } from '../common/decorators';
import { UserRole } from '../common/enums';
import { ResponseMessage } from '../common/interceptors/response.interceptor';
import { AuthUser } from '../common/types';
import { CreateAchievementDto, MyAchievementsQueryDto, UpdateAchievementDto } from './achievements.dto';
import { AchievementsService, MAX_FILE_BYTES } from './achievements.service';

@ApiTags('Achievements')
@ApiBearerAuth()
@Controller('achievements')
export class AchievementsController {
  constructor(private service: AchievementsService) {}

  @Post() @Roles(UserRole.STUDENT) @Throttle({ default: { limit: 20, ttl: 60_000 } }) @ResponseMessage('Draft prestasi dibuat')
  @ApiOperation({ summary: 'Buat draft prestasi (untuk tim: ketua yang mengajukan, anggota diambil dari tim sah)' })
  create(@CurrentUser() u: AuthUser, @Body() dto: CreateAchievementDto) { return this.service.create(u.studentId!, dto); }

  @Get('my') @Roles(UserRole.STUDENT) @ApiOperation({ summary: 'Pengajuan prestasi saya' })
  mine(@CurrentUser() u: AuthUser, @Query() q: MyAchievementsQueryDto) { return this.service.mine(u.studentId!, q); }

  @Get(':id') @ApiOperation({ summary: 'Detail pengajuan (anggota prestasi atau Admin)' })
  detail(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.service.detail(u, id); }

  @Patch(':id') @Roles(UserRole.STUDENT) @ApiOperation({ summary: 'Ubah draft / pengajuan yang diminta direvisi' })
  update(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateAchievementDto) { return this.service.update(u.studentId!, id, dto); }

  @Post(':id/files') @Roles(UserRole.STUDENT) @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ResponseMessage('File diunggah')
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: MAX_FILE_BYTES, files: 1 } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary', description: 'JPEG / PNG / PDF, maks 5 MB' } }, required: ['file'] } })
  @ApiOperation({ summary: 'Unggah bukti sertifikat (private storage)' })
  upload(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @UploadedFile() file: Express.Multer.File) {
    return this.service.addFile(u.studentId!, id, file);
  }

  @Delete(':id/files/:fileId') @Roles(UserRole.STUDENT) @HttpCode(200) @ApiOperation({ summary: 'Hapus file bukti (hanya saat draft / revisi)' })
  removeFile(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('fileId', ParseUUIDPipe) fileId: string) {
    return this.service.removeFile(u.studentId!, id, fileId);
  }

  @Get(':id/files/:fileId/download')
  @ApiOperation({ summary: 'Unduh file bukti: signed URL berumur pendek (Supabase) atau stream (lokal). Hanya anggota/Admin.' })
  download(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('fileId', ParseUUIDPipe) fileId: string) {
    return this.service.download(u, id, fileId);
  }

  @Post(':id/submit') @Roles(UserRole.STUDENT) @HttpCode(200)
  @ApiOperation({ summary: 'Kirim pengajuan. Belum menghasilkan EXP.' })
  submit(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.service.submit(u.studentId!, id); }
}

@ApiTags('Student')
@ApiBearerAuth()
@Roles(UserRole.STUDENT)
@Controller('students/me/achievements')
export class StudentAchievementsController {
  constructor(private service: AchievementsService) {}

  @Get() @ApiOperation({ summary: 'Prestasi saya (alias dari /achievements/my)' })
  list(@CurrentUser() u: AuthUser, @Query() q: MyAchievementsQueryDto) { return this.service.mine(u.studentId!, q); }
}
