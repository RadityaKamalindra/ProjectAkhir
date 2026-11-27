import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { Category } from '../categories/category.entity';
import { UserStatus } from '../common/enums';
import { PaginationDto, paginated } from '../common/pagination';
import { escapeLike, randomToken } from '../common/utils';
import { RefreshToken } from '../users/refresh-token.entity';
import { User } from '../users/user.entity';
import { ImportAllowlistDto, InterestItemDto, UpdateProfileDto } from './students.dto';
import { StudentAllowlist } from './student-allowlist.entity';
import { StudentInterest } from './student-interest.entity';
import { Student } from './student.entity';

@Injectable()
export class StudentsService {
  constructor(
    private ds: DataSource,
    private audit: AuditLogsService,
    @InjectRepository(Student) private students: Repository<Student>,
    @InjectRepository(StudentInterest) private interests: Repository<StudentInterest>,
    @InjectRepository(StudentAllowlist) private allowlist: Repository<StudentAllowlist>,
    @InjectRepository(User) private users: Repository<User>,
    @InjectRepository(Category) private categories: Repository<Category>,
  ) {}

  private async mustGet(studentId: string | null) {
    if (!studentId) throw new NotFoundException('Profil siswa tidak ditemukan');
    const s = await this.students.findOne({ where: { id: studentId } });
    if (!s) throw new NotFoundException('Profil siswa tidak ditemukan');
    return s;
  }

  async me(studentId: string | null) {
    const s = await this.mustGet(studentId);
    return { ...s, level: levelFromExp(s.totalExp) };
  }

  async updateMe(studentId: string | null, dto: UpdateProfileDto) {
    const s = await this.mustGet(studentId);
    // Hanya field whitelist DTO yang disentuh. role/totalExp/studentNumber tidak mungkin ikut.
    if (dto.nickname !== undefined) s.nickname = dto.nickname || null;
    if (dto.bio !== undefined) s.bio = dto.bio || null;
    if (dto.avatarUrl !== undefined) s.avatarUrl = dto.avatarUrl || null;
    await this.students.save(s);
    return this.me(s.id);
  }

  async getInterests(studentId: string | null) {
    await this.mustGet(studentId);
    return this.interests.find({ where: { studentId: studentId! }, relations: { category: true }, order: { weight: 'DESC' } });
  }

  async setInterests(studentId: string | null, items: InterestItemDto[]) {
    const s = await this.mustGet(studentId);
    const ids = items.map((i) => i.categoryId);
    if (new Set(ids).size !== ids.length) throw new BadRequestException('Kategori minat tidak boleh duplikat');
    if (ids.length) {
      const found = await this.categories.createQueryBuilder('c').where('c.id IN (:...ids)', { ids }).getCount();
      if (found !== ids.length) throw new BadRequestException('Ada kategori yang tidak ditemukan');
    }
    await this.ds.transaction(async (m) => {
      await m.delete(StudentInterest, { studentId: s.id });
      if (items.length) await m.insert(StudentInterest, items.map((i) => ({ studentId: s.id, categoryId: i.categoryId, weight: i.weight })));
    });
    return this.getInterests(s.id);
  }

  async setVisibility(studentId: string | null, isPublic: boolean) {
    const s = await this.mustGet(studentId);
    s.isPublic = isPublic;
    // Slug acak (tidak bisa ditebak, tidak memuat NIS/nama). Dipertahankan agar tautan tidak berubah.
    if (isPublic && !s.publicSlug) s.publicSlug = randomToken(9);
    await this.students.save(s);
    return { isPublic: s.isPublic, publicSlug: s.isPublic ? s.publicSlug : null, publicPath: s.isPublic ? `/api/v1/public/passport/${s.publicSlug}` : null };
  }

  // ------------------------------------------------------------------- admin
  async importAllowlist(adminId: string, dto: ImportAllowlistDto) {
    const nises = dto.students.map((s) => s.nis);
    const emails = dto.students.map((s) => s.schoolEmail);
    if (new Set(nises).size !== nises.length || new Set(emails).size !== emails.length) {
      throw new BadRequestException('Terdapat NIS atau email duplikat di dalam data impor');
    }
    let created = 0, skipped = 0;
    await this.ds.transaction(async (m) => {
      for (const s of dto.students) {
        const res = await m.createQueryBuilder().insert().into(StudentAllowlist).values(s)
          .orIgnore().execute();
        if (res.identifiers.length && res.identifiers[0]) created++; else skipped++;
      }
      await this.audit.log(adminId, 'ALLOWLIST_IMPORTED', 'student_allowlist', undefined, { created, skipped, total: dto.students.length }, m);
    });
    return { created, skippedExisting: skipped, total: dto.students.length };
  }

  async listAllowlist(q: PaginationDto & { search?: string }) {
    const qb = this.allowlist.createQueryBuilder('a').orderBy('a.className').addOrderBy('a.fullName')
      .skip((q.page - 1) * q.limit).take(q.limit);
    if (q.search) qb.andWhere(`(a.fullName ILIKE :s ESCAPE '\\' OR a.nis ILIKE :s ESCAPE '\\')`, { s: `%${escapeLike(q.search)}%` });
    const [items, total] = await qb.getManyAndCount();
    return paginated(items, total, q);
  }

  async listStudents(q: PaginationDto & { search?: string }) {
    const qb = this.students.createQueryBuilder('s').innerJoinAndSelect('s.user', 'u')
      .orderBy('s.fullName').skip((q.page - 1) * q.limit).take(q.limit);
    if (q.search) qb.andWhere(`(s.fullName ILIKE :s ESCAPE '\\' OR s.studentNumber ILIKE :s ESCAPE '\\')`, { s: `%${escapeLike(q.search)}%` });
    const [rows, total] = await qb.getManyAndCount();
    const items = rows.map((s) => ({
      id: s.id, userId: s.userId, studentNumber: s.studentNumber, fullName: s.fullName, className: s.className,
      totalExp: s.totalExp, email: s.user.email, accountStatus: s.user.status,
    }));
    return paginated(items, total, q);
  }

  async setAccountStatus(adminId: string, studentId: string, status: UserStatus) {
    const s = await this.students.findOne({ where: { id: studentId } });
    if (!s) throw new NotFoundException('Siswa tidak ditemukan');
    await this.users.update(s.userId, { status });
    if (status === UserStatus.SUSPENDED) {
      await this.ds.getRepository(RefreshToken).createQueryBuilder().update().set({ revokedAt: new Date() })
        .where('user_id = :id AND revoked_at IS NULL', { id: s.userId }).execute();
    }
    await this.audit.log(adminId, 'STUDENT_STATUS_CHANGED', 'students', s.id, { status });
    return { id: s.id, accountStatus: status };
  }
}

export function levelFromExp(exp: number): number {
  if (exp >= 1000) return 5;
  if (exp >= 500) return 4;
  if (exp >= 250) return 3;
  if (exp >= 100) return 2;
  return 1;
}
