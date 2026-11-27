import { BadRequestException, ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { Category } from '../categories/category.entity';
import {
  AchievementStatus, CompetitionLevel, CompetitionStatus, CompetitionType, RegistrationStatus, UserRole,
} from '../common/enums';
import { paginated } from '../common/pagination';
import { AuthUser } from '../common/types';
import { escapeLike } from '../common/utils';
import { Achievement } from '../achievements/achievement.entity';
import { Registration } from '../registrations/registration.entity';
import { StudentInterest } from '../students/student-interest.entity';
import { Competition } from './competition.entity';
import { CreateCompetitionDto, ListCompetitionsDto, UpdateCompetitionDto } from './competitions.dto';
import { SavedCompetition } from './saved-competition.entity';

const LEVEL_ORDER: CompetitionLevel[] = [
  CompetitionLevel.SEKOLAH, CompetitionLevel.KOTA_KABUPATEN, CompetitionLevel.PROVINSI,
  CompetitionLevel.NASIONAL, CompetitionLevel.INTERNASIONAL,
];
const lvl = (l: CompetitionLevel) => LEVEL_ORDER.indexOf(l);

/** Bobot ilustratif sesuai dokumen: minat 40, format 20, tingkat 15, online/offline 15, pengalaman 10. */
export const RECOMMENDATION_WEIGHTS = { interest: 0.4, format: 0.2, level: 0.15, mode: 0.15, experience: 0.1 };

@Injectable()
export class CompetitionsService {
  constructor(
    private audit: AuditLogsService,
    @InjectRepository(Competition) private repo: Repository<Competition>,
    @InjectRepository(Category) private categories: Repository<Category>,
    @InjectRepository(SavedCompetition) private saved: Repository<SavedCompetition>,
    @InjectRepository(StudentInterest) private interests: Repository<StudentInterest>,
    @InjectRepository(Registration) private registrations: Repository<Registration>,
    @InjectRepository(Achievement) private achievements: Repository<Achievement>,
  ) {}

  // ------------------------------------------------------------------ views
  private view(c: Competition) {
    const now = Date.now();
    const deadlinePassed = c.registrationDeadline.getTime() < now;
    const labels: string[] = [];
    if (c.adminReviewed) labels.push('Admin Reviewed');
    if (c.officialLink) labels.push('Official Link');
    if (now - c.updatedAt.getTime() < 7 * 86_400_000 && c.updatedAt.getTime() - c.createdAt.getTime() > 60_000) labels.push('Updated');
    if (deadlinePassed) labels.push('Deadline Passed');
    return { ...c, deadlinePassed, labels };
  }

  // ------------------------------------------------------------------- CRUD
  private normalize(dto: Partial<CreateCompetitionDto>, current?: Competition) {
    const type = dto.competitionType ?? current?.competitionType;
    let min = dto.minTeamSize ?? current?.minTeamSize ?? 1;
    let max = dto.maxTeamSize ?? current?.maxTeamSize ?? 1;
    if (type === CompetitionType.INDIVIDUAL) { min = 1; max = 1; }
    else if (type === CompetitionType.TEAM) {
      if (min < 2) min = 2;
      if (max < min) throw new UnprocessableEntityException('maxTeamSize tidak boleh lebih kecil dari minTeamSize');
    }
    const start = dto.registrationStart ?? current?.registrationStart ?? null;
    const deadline = dto.registrationDeadline ?? current?.registrationDeadline;
    if (start && deadline && start > deadline) throw new UnprocessableEntityException('registrationStart tidak boleh setelah registrationDeadline');
    const event = dto.eventDate ?? current?.eventDate ?? null;
    if (event && deadline && event < start!) throw new UnprocessableEntityException('eventDate tidak boleh sebelum registrationStart');
    return { min, max };
  }

  async create(user: AuthUser, dto: CreateCompetitionDto) {
    if (!(await this.categories.exists({ where: { id: dto.categoryId } }))) throw new BadRequestException('Kategori tidak ditemukan');
    const { min, max } = this.normalize(dto);
    const c = await this.repo.save(this.repo.create({
      ...dto,
      minTeamSize: min, maxTeamSize: max,
      sourceUrl: dto.sourceUrl ?? null, registrationStart: dto.registrationStart ?? null, eventDate: dto.eventDate ?? null,
      status: dto.status ?? CompetitionStatus.DRAFT,
      createdBy: user.id,
    }));
    await this.audit.log(user.id, 'COMPETITION_CREATED', 'competitions', c.id, { title: c.title, status: c.status });
    return this.view(c);
  }

  async update(user: AuthUser, id: string, dto: UpdateCompetitionDto) {
    const c = await this.repo.findOne({ where: { id } });
    if (!c) throw new NotFoundException('Kompetisi tidak ditemukan');
    if (dto.categoryId && !(await this.categories.exists({ where: { id: dto.categoryId } }))) throw new BadRequestException('Kategori tidak ditemukan');
    const { min, max } = this.normalize(dto, c);
    const before = { status: c.status, registrationDeadline: c.registrationDeadline };
    Object.assign(c, dto, { minTeamSize: min, maxTeamSize: max });
    await this.repo.save(c);
    await this.audit.log(user.id, 'COMPETITION_UPDATED', 'competitions', c.id, { fields: Object.keys(dto) });
    return { competition: this.view(c), deadlineChanged: before.registrationDeadline.getTime() !== c.registrationDeadline.getTime() };
  }

  async archive(user: AuthUser, id: string) {
    const c = await this.repo.findOne({ where: { id } });
    if (!c) throw new NotFoundException('Kompetisi tidak ditemukan');
    c.status = CompetitionStatus.ARCHIVED;
    await this.repo.save(c);
    await this.audit.log(user.id, 'COMPETITION_ARCHIVED', 'competitions', id);
    return this.view(c);
  }

  async findOneFor(user: AuthUser, id: string) {
    const c = await this.repo.findOne({ where: { id }, relations: { category: true } });
    // Siswa tidak boleh melihat DRAFT; dibalas 404 agar keberadaannya tidak bocor.
    if (!c || (user.role !== UserRole.ADMIN && c.status === CompetitionStatus.DRAFT)) throw new NotFoundException('Kompetisi tidak ditemukan');
    return this.view(c);
  }

  async list(user: AuthUser, q: ListCompetitionsDto) {
    const qb = this.repo.createQueryBuilder('c').leftJoinAndSelect('c.category', 'cat');
    if (user.role === UserRole.ADMIN) {
      if (q.status) qb.andWhere('c.status = :st', { st: q.status });
    } else {
      qb.andWhere('c.status = :st', { st: CompetitionStatus.PUBLISHED });
    }
    if (q.q) qb.andWhere(`(c.title ILIKE :q ESCAPE '\\' OR c.organizer ILIKE :q ESCAPE '\\')`, { q: `%${escapeLike(q.q)}%` });
    if (q.categoryId) qb.andWhere('c.categoryId = :cat', { cat: q.categoryId });
    if (q.level) qb.andWhere('c.competitionLevel = :lv', { lv: q.level });
    if (q.mode) qb.andWhere('c.mode = :mode', { mode: q.mode });
    if (q.type) qb.andWhere('c.competitionType = :type', { type: q.type });
    if (q.deadlineFrom) qb.andWhere('c.registrationDeadline >= :df', { df: q.deadlineFrom });
    if (q.deadlineTo) qb.andWhere('c.registrationDeadline <= :dt', { dt: q.deadlineTo });
    if (q.openOnly) qb.andWhere('c.registrationDeadline > now()');
    if (q.sort === 'newest') qb.orderBy('c.createdAt', 'DESC');
    else qb.orderBy('c.registrationDeadline', 'ASC');
    qb.skip((q.page - 1) * q.limit).take(q.limit);
    const [items, total] = await qb.getManyAndCount();
    return paginated(items.map((c) => this.view(c)), total, q);
  }

  // ------------------------------------------------------------- bookmarks
  async save(studentId: string, competitionId: string) {
    const c = await this.repo.findOne({ where: { id: competitionId, status: CompetitionStatus.PUBLISHED } });
    if (!c) throw new NotFoundException('Kompetisi tidak ditemukan');
    if (await this.saved.exists({ where: { studentId, competitionId } })) throw new ConflictException('Kompetisi sudah tersimpan');
    return this.saved.save(this.saved.create({ studentId, competitionId }));
  }

  async listSaved(studentId: string, q: { page: number; limit: number }) {
    const [rows, total] = await this.saved.findAndCount({
      where: { studentId }, relations: { competition: { category: true } },
      order: { createdAt: 'DESC' }, skip: (q.page - 1) * q.limit, take: q.limit,
    });
    return paginated(rows.map((r) => ({ id: r.id, savedAt: r.createdAt, competition: this.view(r.competition) })), total, q);
  }

  async unsave(studentId: string, id: string) {
    // Kepemilikan dicek lewat studentId pada query: bookmark siswa lain = 404.
    const res = await this.saved.delete({ id, studentId });
    if (!res.affected) throw new NotFoundException('Bookmark tidak ditemukan');
    return { id };
  }

  // ------------------------------------------------------------- deadlines
  async myDeadlines(studentId: string, days: number) {
    const until = new Date(Date.now() + days * 86_400_000);
    const [saved, regs] = await Promise.all([
      this.saved.find({ where: { studentId }, relations: { competition: true } }),
      this.registrations.find({ where: { studentId }, relations: { competition: true } }),
    ]);
    const map = new Map<string, { competition: Competition; sources: Set<string> }>();
    const add = (c: Competition, src: string) => {
      if (c.status === CompetitionStatus.ARCHIVED) return;
      const e = map.get(c.id) ?? { competition: c, sources: new Set<string>() };
      e.sources.add(src); map.set(c.id, e);
    };
    saved.forEach((s) => add(s.competition, 'SAVED'));
    regs.filter((r) => ![RegistrationStatus.WITHDRAWN, RegistrationStatus.FINISHED].includes(r.status)).forEach((r) => add(r.competition, 'TRACKED'));
    const now = Date.now();
    return [...map.values()]
      .filter(({ competition: c }) => c.registrationDeadline.getTime() > now && c.registrationDeadline <= until)
      .map(({ competition: c, sources }) => {
        const daysLeft = Math.ceil((c.registrationDeadline.getTime() - now) / 86_400_000);
        const reminder = daysLeft <= 1 ? 'H-1' : daysLeft <= 3 ? 'H-3' : daysLeft <= 7 ? 'H-7' : null;
        return { competitionId: c.id, title: c.title, registrationDeadline: c.registrationDeadline, daysLeft, reminder, sources: [...sources] };
      })
      .sort((a, b) => a.registrationDeadline.getTime() - b.registrationDeadline.getTime());
  }

  // ------------------------------------------------------- recommendation
  /**
   * Weighted Matching Score: Score = sum(w_i * m_i), m_i dalam [0,1].
   * Aturan sederhana & transparan; bukan jaminan cocok/menang. Bila data riwayat belum ada,
   * kriteria yang butuh riwayat bernilai netral 0.5.
   */
  async recommend(studentId: string, limit: number) {
    const [ints, regs, saved] = await Promise.all([
      this.interests.find({ where: { studentId } }),
      this.registrations.find({ where: { studentId }, relations: { competition: true } }),
      this.saved.find({ where: { studentId }, relations: { competition: true } }),
    ]);
    const verified = await this.achievements.createQueryBuilder('a')
      .innerJoin('achievement_members', 'm', 'm.achievement_id = a.id')
      .where('m.student_id = :studentId AND a.status = :st', { studentId, st: AchievementStatus.VERIFIED }).getMany();

    const history = [...regs.map((r) => r.competition), ...saved.map((s) => s.competition)];
    const interestMap = new Map(ints.map((i) => [i.categoryId, i.weight]));
    const share = (pred: (c: Competition) => boolean) => (history.length ? history.filter(pred).length / history.length : 0.5);
    const lvls = [...history.map((c) => lvl(c.competitionLevel)), ...verified.map((a) => lvl(a.achievementLevel))];
    const avgLvl = lvls.length ? lvls.reduce((a, b) => a + b, 0) / lvls.length : null;
    const maxVerified = verified.length ? Math.max(...verified.map((a) => lvl(a.achievementLevel))) : -1;

    const candidates = await this.repo.find({
      where: { status: CompetitionStatus.PUBLISHED }, relations: { category: true },
      order: { registrationDeadline: 'ASC' }, take: 500,
    });
    const now = Date.now();
    const W = RECOMMENDATION_WEIGHTS;
    const exclude = new Set(regs.filter((r) => r.status !== RegistrationStatus.WITHDRAWN).map((r) => r.competitionId));

    const scored = candidates
      .filter((c) => c.registrationDeadline.getTime() > now && !exclude.has(c.id))
      .map((c) => {
        const m = {
          interest: ints.length ? (interestMap.get(c.categoryId) ?? 0) / 5 : 0.5,
          format: share((h) => h.competitionType === c.competitionType),
          level: avgLvl === null ? 0.5 : Math.max(0, 1 - Math.abs(lvl(c.competitionLevel) - avgLvl) / 4),
          mode: share((h) => h.mode === c.mode),
          experience: Math.max(0, 1 - Math.max(0, lvl(c.competitionLevel) - (maxVerified + 1)) * 0.25),
        };
        const score = W.interest * m.interest + W.format * m.format + W.level * m.level + W.mode * m.mode + W.experience * m.experience;
        return { score: Math.round(score * 1000) / 10, breakdown: m, competition: this.view(c) };
      })
      .sort((a, b) => b.score - a.score || a.competition.registrationDeadline.getTime() - b.competition.registrationDeadline.getTime())
      .slice(0, limit);
    return scored;
  }
}
