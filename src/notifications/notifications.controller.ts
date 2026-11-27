import { Controller, Get, Param, ParseUUIDPipe, Patch, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional } from 'class-validator';
import { CurrentUser } from '../common/decorators';
import { PaginationDto } from '../common/pagination';
import { AuthUser } from '../common/types';
import { NotificationsService } from './notifications.service';

class NotifQueryDto extends PaginationDto {
  @ApiPropertyOptional() @IsOptional() @Transform(({ value }) => value === 'true' || value === true) @IsBoolean()
  unreadOnly?: boolean;
}

@ApiTags('Notifications')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private service: NotificationsService) {}

  @Get() @ApiOperation({ summary: 'Daftar notifikasi saya' })
  list(@CurrentUser() u: AuthUser, @Query() q: NotifQueryDto) { return this.service.list(u.id, q, q.unreadOnly); }

  // Harus sebelum ':id/read' agar 'read-all' tidak dibaca sebagai id
  @Patch('read-all') @ApiOperation({ summary: 'Tandai semua notifikasi dibaca' })
  readAll(@CurrentUser() u: AuthUser) { return this.service.readAll(u.id); }

  @Patch(':id/read') @ApiOperation({ summary: 'Tandai satu notifikasi dibaca' })
  read(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.service.markRead(u.id, id); }
}
