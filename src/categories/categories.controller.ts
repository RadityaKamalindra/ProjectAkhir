import { Body, ConflictException, Controller, Delete, Get, HttpCode, NotFoundException, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Repository } from 'typeorm';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { CurrentUser, Roles } from '../common/decorators';
import { UserRole } from '../common/enums';
import { AuthUser } from '../common/types';
import { Competition } from '../competitions/competition.entity';
import { Category } from './category.entity';
import { CreateCategoryDto, UpdateCategoryDto } from './categories.dto';

@ApiTags('Categories')
@ApiBearerAuth()
@Controller('categories')
export class CategoriesController {
  constructor(
    private audit: AuditLogsService,
    @InjectRepository(Category) private repo: Repository<Category>,
    @InjectRepository(Competition) private competitions: Repository<Competition>,
  ) {}

  @Get() @ApiOperation({ summary: 'Daftar kategori' })
  list() { return this.repo.find({ order: { name: 'ASC' } }); }

  @Post() @Roles(UserRole.ADMIN) @ApiOperation({ summary: 'Buat kategori (Admin)' })
  async create(@CurrentUser() u: AuthUser, @Body() dto: CreateCategoryDto) {
    if (await this.repo.exists({ where: { name: dto.name } })) throw new ConflictException('Kategori sudah ada');
    const c = await this.repo.save(this.repo.create({ name: dto.name, description: dto.description ?? null }));
    await this.audit.log(u.id, 'CATEGORY_CREATED', 'categories', c.id);
    return c;
  }

  @Patch(':id') @Roles(UserRole.ADMIN) @ApiOperation({ summary: 'Ubah kategori (Admin)' })
  async update(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCategoryDto) {
    const c = await this.repo.findOne({ where: { id } });
    if (!c) throw new NotFoundException('Kategori tidak ditemukan');
    if (dto.name !== undefined) c.name = dto.name;
    if (dto.description !== undefined) c.description = dto.description || null;
    await this.repo.save(c);
    await this.audit.log(u.id, 'CATEGORY_UPDATED', 'categories', c.id);
    return c;
  }

  @Delete(':id') @Roles(UserRole.ADMIN) @HttpCode(200) @ApiOperation({ summary: 'Hapus kategori (ditolak jika masih dipakai kompetisi)' })
  async remove(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const c = await this.repo.findOne({ where: { id } });
    if (!c) throw new NotFoundException('Kategori tidak ditemukan');
    if (await this.competitions.exists({ where: { categoryId: id } })) throw new ConflictException('Kategori masih dipakai oleh kompetisi');
    await this.repo.delete(id);
    await this.audit.log(u.id, 'CATEGORY_DELETED', 'categories', id);
    return { id };
  }
}
