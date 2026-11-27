import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { AchievementRank, AchievementStatus, CompetitionLevel, PointTransactionType } from '../common/enums';
import { paginated, PaginationDto } from '../common/pagination';
import { NotificationsService } from '../notifications/notifications.service';
import { Student } from '../students/student.entity';
import { levelFromExp } from '../students/students.service';
import { Achievement } from '../achievements/achievement.entity';
import { Badge, PointRule, PointTransaction, StudentBadge } from './gamification.entities';
import { CreatePointRuleDto, UpdatePointRuleDto } from './gamification.dto';

const LEVEL_THRESHOLDS = [0, 100, 250, 500, 1000];
const LEVEL_ORDER = Object.values(CompetitionLevel);

@Injectable()
export class GamificationService {
  constructor(
    private ds: DataSource,
    private audit: AuditLogsService,
    private notif: NotificationsService,
    @InjectRepository(PointRule) private rules: Repository<PointRule>,
    @InjectRepository(PointTransaction) private txs: Repository<PointTransaction>,
    @InjectRepository(Badge) private badges: Repository<Badge>,
    @InjectRepository(StudentBadge) private studentBadges: Repository<StudentBadge>,
    @InjectRepository(Student) private students: Repository<Student>,
  ) {}

  // ----------------------------------------------------------------- awards
  /**
   * Dipanggil HANYA dari proses approve (di dalam transaksi pemanggil).
   * EXP dihitung dari point_rules di database; klien tidak pernah menentukan jumlah.
   * Partial unique index (achievement_id, student_id) WHERE AWARD menjamin tidak ada award ganda.
   */
  async awardForAchievement(m: EntityManager, ach: Achievement, memberStudentIds: string[], actorUserId: string) {
    const rule = await m.findOne(PointRule, { where: { competitionLevel: ach.achievementLevel, achievementRank: ach.rank, isActive: true } });
    const amount = rule?.expAmount ?? 0;
    const awarded: Array<{ studentId: string; amount: number }> = [];

    for (const studentId of memberStudentIds) {
      if (amount > 0) {
        await m.insert(PointTransaction, {
          studentId, achievementId: ach.id, pointRuleId: rule!.id, amount,
          transactionType: PointTransactionType.AWARD, description: `Prestasi terverifikasi: ${ach.title}`,
        });
        await m.createQueryBuilder().update(Student).set({ totalExp: () => `total_exp + ${amount}` }).where('id = :id', { id: studentId }).execute();
        awarded.push({ studentId, amount });
      }
      await this.evaluateBadges(m, studentId);
    }
    await this.audit.log(actorUserId, 'EXP_AWARDED', 'achievements', ach.id, { amountPerStudent: amount, students: memberStudentIds.length, ruleId: rule?.id ?? null }, m);
    return { amountPerStudent: amount, awarded };
  }

  async evaluateBadges(m: EntityManager, studentId: string) {
    const [all, owned] = await Promise.all([
      m.find(Badge), m.find(StudentBadge, { where: { studentId } }),
    ]);
    const ownedIds = new Set(owned.map((o) => o.badgeId));
    const todo = all.filter((b) => !ownedIds.has(b.id));
    if (!todo.length) return [];

    const verified: Array<{ level: CompetitionLevel; rank: AchievementRank; category: string | null }> = await m.query(
      `SELECT a.achievement_level AS level, a.rank AS rank, cat.name AS category
         FROM achievements a
         JOIN achievement_members am ON am.achievement_id = a.id
         LEFT JOIN competitions c ON c.id = a.competition_id
         LEFT JOIN categories cat ON cat.id = c.category_id
        WHERE am.student_id = $1 AND a.status = $2`, [studentId, AchievementStatus.VERIFIED]);
    const [{ count: tracked }] = await m.query(`SELECT COUNT(*)::int AS count FROM registrations WHERE student_id = $1 AND status <> 'WITHDRAWN'`, [studentId]);

    const earned: Badge[] = [];
    for (const b of todo) {
      const r = b.requirement as any;
      let ok = false;
      switch (r?.type) {
        case 'VERIFIED_COUNT': ok = verified.length >= (r.min ?? 1); break;
        case 'LEVEL_AT_LEAST': ok = verified.some((v) => LEVEL_ORDER.indexOf(v.level) >= LEVEL_ORDER.indexOf(r.level)); break;
        case 'RANK_COUNT': ok = verified.filter((v) => v.rank === r.rank).length >= (r.min ?? 1); break;
        case 'CATEGORY_COUNT': ok = verified.filter((v) => v.category === r.category).length >= (r.min ?? 1); break;
        case 'TRACKED_COUNT': ok = Number(tracked) >= (r.min ?? 1); break;
      }
      if (ok) earned.push(b);
    }
    if (earned.length) {
      await m.createQueryBuilder().insert().into(StudentBadge).values(earned.map((b) => ({ studentId, badgeId: b.id }))).orIgnore().execute();
      const st = await m.findOne(Student, { where: { id: studentId } });
      if (st) for (const b of earned) await this.notif.create(st.userId, 'Badge baru!', `Kamu memperoleh badge "${b.name}".`, 'BADGE_EARNED', m);
    }
    return earned;
  }

  // --------------------------------------------------------------- student
  async myPoints(studentId: string) {
    const s = await this.students.findOne({ where: { id: studentId } });
    if (!s) throw new NotFoundException('Profil siswa tidak ditemukan');
    // Sumber kebenaran = point_transactions; totalExp hanya cache.
    const [{ sum }] = await this.txs.createQueryBuilder('t').select('COALESCE(SUM(t.amount),0)', 'sum').where('t.studentId = :id', { id: studentId }).getRawMany();
    const level = levelFromExp(s.totalExp);
    const next = level < 5 ? LEVEL_THRESHOLDS[level] : null;
    return { totalExp: s.totalExp, ledgerTotal: Number(sum), level, nextLevelAt: next, expToNextLevel: next === null ? 0 : next - s.totalExp };
  }

  async history(studentId: string, q: PaginationDto) {
    const [items, total] = await this.txs.findAndCount({
      where: { studentId }, relations: { achievement: true }, order: { createdAt: 'DESC' }, skip: (q.page - 1) * q.limit, take: q.limit,
    });
    return paginated(items.map((t) => ({
      id: t.id, amount: t.amount, type: t.transactionType, description: t.description, createdAt: t.createdAt,
      achievement: t.achievement ? { id: t.achievement.id, title: t.achievement.title } : null,
    })), total, q);
  }

  allBadges() { return this.badges.find({ order: { name: 'ASC' } }); }

  async myBadges(studentId: string) {
    const rows = await this.studentBadges.find({ where: { studentId }, relations: { badge: true }, order: { createdAt: 'DESC' } });
    return rows.map((r) => ({ id: r.badge.id, code: r.badge.code, name: r.badge.name, description: r.badge.description, iconUrl: r.badge.iconUrl, earnedAt: r.createdAt }));
  }

  async leaderboard(q: PaginationDto, studentId: string | null) {
    const offset = (q.page - 1) * q.limit;
    const rows: any[] = await this.ds.query(
      `SELECT * FROM (
         SELECT s.id, COALESCE(NULLIF(s.nickname,''), s.full_name) AS name, s.class_name AS "className",
                s.total_exp AS "totalExp", ROW_NUMBER() OVER (ORDER BY s.total_exp DESC, s.created_at ASC)::int AS rank
           FROM students s
           JOIN users u ON u.id = s.user_id AND u.status = 'ACTIVE'
          WHERE s.total_exp > 0) r
       ORDER BY rank LIMIT $1 OFFSET $2`, [q.limit, offset]);
    const [{ count }] = await this.ds.query(`SELECT COUNT(*)::int AS count FROM students s JOIN users u ON u.id = s.user_id AND u.status = 'ACTIVE' WHERE s.total_exp > 0`);
    let me: any = null;
    if (studentId) {
      const r = await this.ds.query(
        `SELECT rank, "totalExp" FROM (SELECT s.id, s.total_exp AS "totalExp", ROW_NUMBER() OVER (ORDER BY s.total_exp DESC, s.created_at ASC)::int AS rank
           FROM students s JOIN users u ON u.id = s.user_id AND u.status = 'ACTIVE' WHERE s.total_exp > 0) x WHERE id = $1`, [studentId]);
      me = r[0] ?? null;
    }
    const items = rows.map((r) => ({ rank: r.rank, name: r.name, className: r.className, totalExp: r.totalExp, level: levelFromExp(r.totalExp), isMe: r.id === studentId }));
    const res = paginated(items, count, q);
    return { items: res.items, meta: { ...res.meta, me } };
  }

  // ----------------------------------------------------------------- admin
  listRules() { return this.rules.find({ order: { competitionLevel: 'ASC', achievementRank: 'ASC' } }); }

  async createRule(adminId: string, dto: CreatePointRuleDto) {
    if (await this.rules.exists({ where: { competitionLevel: dto.competitionLevel, achievementRank: dto.achievementRank } })) {
      throw new ConflictException('Aturan untuk tingkat dan peringkat tersebut sudah ada. Gunakan PATCH untuk mengubah.');
    }
    const r = await this.rules.save(this.rules.create({ ...dto, isActive: dto.isActive ?? true }));
    await this.audit.log(adminId, 'POINT_RULE_CREATED', 'point_rules', r.id, { ...dto });
    return r;
  }

  async updateRule(adminId: string, id: string, dto: UpdatePointRuleDto) {
    const r = await this.rules.findOne({ where: { id } });
    if (!r) throw new NotFoundException('Aturan tidak ditemukan');
    const before = { expAmount: r.expAmount, isActive: r.isActive };
    Object.assign(r, dto);
    await this.rules.save(r);
    // Perubahan aturan tidak mengubah transaksi lama (riwayat tetap utuh).
    await this.audit.log(adminId, 'POINT_RULE_UPDATED', 'point_rules', r.id, { before, after: dto });
    return r;
  }
}
