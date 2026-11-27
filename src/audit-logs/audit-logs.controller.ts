import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';
import { Roles } from '../common/decorators';
import { UserRole } from '../common/enums';
import { PaginationDto } from '../common/pagination';
import { AuditLogsService } from './audit-logs.service';

class AuditQueryDto extends PaginationDto {
  @ApiPropertyOptional() @IsOptional() @IsString() action?: string;
}

@ApiTags('Admin - Audit')
@ApiBearerAuth()
@Roles(UserRole.ADMIN)
@Controller('admin/audit-logs')
export class AuditLogsController {
  constructor(private service: AuditLogsService) {}

  @Get()
  @ApiOperation({ summary: 'Melihat audit log (read-only)' })
  list(@Query() q: AuditQueryDto) {
    return this.service.list(q);
  }
}
