import { ConflictException, ForbiddenException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { AchievementStatus, VerificationDecision, VerificationType } from '../common/enums';
import { paginated } from '../common/pagination';
import { AuthUser } from '../common/types';
import { GamificationService } from '../gamification/gamification.service';
import { NotificationsService } from '../notifications/notifications.service';
import { Student } from '../students/student.entity';
import { Achievement, AchievementFile, AchievementMember, AchievementVerification } from '../achievements/achievement.entity';
import { AchievementsService } from '../achievements/achievements.service';
import { ApproveDto, PendingQueryDto, PhysicalVerificationDto, RejectDto, ScreeningDto } from './verification.dto';

const S = AchievementStatus;
const D = VerificationDecision;
const OPEN_QUEUE = [S.SUBMITTED, S.SCREENING, S.PENDING_PHYSICAL_VERIFICATION];

export const PHYSICAL_NOTICE =
  'Pengajuan prestasi berhasil dikirim dan sedang menunggu verifikasi fisik. Silakan bawa sertifikat asli ke ruang Kesiswaan untuk diperiksa oleh admin. Prestasi belum disahkan dan EXP belum diberikan.';

@Injectable()
export class VerificationService {
  constructor(
    private ds: DataSource,
    private audit: AuditLogsService,
    private notif: NotificationsService,
    private gamification: GamificationService,
    private achievements: AchievementsService,
    @InjectRepository(Achievement) private repo: Repository<Achievement>,
    @InjectRepository(AchievementFile) private files: Repository<AchievementFile>,
  ) {}

  // ------------------------------------------------------------------ queue
  async queue(q: PendingQueryDto) {
    const qb = this.repo.createQueryBuilder('a').innerJoinAndSelect('a.submitter', 's')
      .orderBy('a.submittedAt', 'ASC', 'NULLS LAST').skip((q.page - 1) * q.limit).take(q.limit);
    qb.andWhere('a.status IN (:...st)', { st: q.status ? [q.status] : OPEN_QUEUE });
    const [rows, total] = await qb.getManyAndCount();
    const dupCounts = rows.length ? await this.duplicateHashCounts(rows.map((r) => r.id)) : new Map<string, number>();
    const items = rows.map((a) => ({
      id: a.id, title: a.title, rank: a.rank, achievementLevel: a.achievementLevel, achievementYear: a.achievementYear,
      status: a.status, submittedAt: a.submittedAt, isTeam: !!a.teamId,
      submitter: { id: a.submitter.id, fullName: a.submitter.fullName, className: a.submitter.className, studentNumber: a.submitter.studentNumber },
      duplicateFileWarning: (dupCounts.get(a.id) ?? 0) > 0,
    }));
    return paginated(items, total, q);
  }

  private async duplicateHashCounts(ids: string[]) {
    const rows: Array<{ id: string; n: string }> = await this.ds.query(
      `SELECT f.achievement_id AS id, COUNT(*) AS n
         FROM achievement_files f
         JOIN achievement_files o ON o.sha256_hash = f.sha256_hash AND o.achievement_id <> f.achievement_id
        WHERE f.achievement_id = ANY($1::uuid[])
        GROUP BY f.achievement_id`, [ids]);
    return new Map(rows.map((r) => [r.id, Number(r.n)]));
  }

  async detail(admin: AuthUser, id: string) {
    const base = await this.achievements.detail(admin, id);
    const members = await this.ds.getRepository(AchievementMember).find({ where: { achievementId: id }, relations: { student: true } });
    const files = await this.files.find({ where: { achievementId: id } });
    const duplicates = files.length
      ? await this.ds.query(
          `SELECT DISTINCT a.id, a.title, a.status FROM achievement_files f
             JOIN achievements a ON a.id = f.achievement_id
            WHERE f.sha256_hash = ANY($1::text[]) AND f.achievement_id <> $2`, [files.map((f) => f.sha256Hash), id])
      : [];
    return {
      ...base,
      members: members.map((x) => ({ studentId: x.studentId, fullName: x.student.fullName, className: x.student.className, studentNumber: x.student.studentNumber })),
      // Hash sama = indikator dokumen duplikat, bukan bukti tunggal pemalsuan.
      possibleDuplicates: duplicates,
    };
  }

  // ---------------------------------------------------------------- helpers
  private async lock(m: EntityManager, id: string) {
    const a = await m.findOne(Achievement, { where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!a) throw new NotFoundException('Prestasi tidak ditemukan');
    return a;
  }

  private async memberStudents(m: EntityManager, achievementId: string) {
    const rows = await m.find(AchievementMember, { where: { achievementId }, relations: { student: true } });
    return rows.map((r) => r.student);
  }

  private async notifyMembers(m: EntityManager, students: Student[], title: string, message: string, type: string) {
    for (const s of students) await this.notif.create(s.userId, title, message, type, m);
  }

  private async record(m: EntityManager, a: Achievement, admin: AuthUser, type: VerificationType, decision: VerificationDecision, notes?: string | null) {
    await m.insert(AchievementVerification, {
      achievementId: a.id, verifierUserId: admin.id, verificationType: type, decision, notes: notes ?? null, inspectedAt: new Date(),
    });
  }

  // -------------------------------------------------------------- screening
  async screening(admin: AuthUser, id: string, dto: ScreeningDto) {
    if (dto.decision !== D.APPROVED && !dto.notes?.trim()) throw new UnprocessableEntityException('Catatan wajib diisi untuk penolakan atau permintaan revisi');
    return this.ds.transaction(async (m) => {
      const a = await this.lock(m, id);
      if (a.status !== S.SUBMITTED && a.status !== S.SCREENING) throw new ConflictException(`Pemeriksaan awal tidak dapat dilakukan pada status ${a.status}`);
      const students = await this.memberStudents(m, a.id);
      this.assertNotSelf(admin, students);

      const corrections: Record<string, any> = {};
      if (dto.achievementLevel && dto.achievementLevel !== a.achievementLevel) { corrections.level = { from: a.achievementLevel, to: dto.achievementLevel }; a.achievementLevel = dto.achievementLevel; }
      if (dto.rank && dto.rank !== a.rank) { corrections.rank = { from: a.rank, to: dto.rank }; a.rank = dto.rank; }

      const from = a.status;
      if (dto.decision === D.APPROVED) a.status = S.PENDING_PHYSICAL_VERIFICATION;
      else if (dto.decision === D.REVISION) a.status = S.NEEDS_REVISION;
      else a.status = S.REJECTED;
      a.reviewNote = dto.decision === D.APPROVED ? null : dto.notes ?? null;
      await m.save(a);
      await this.record(m, a, admin, VerificationType.SCREENING, dto.decision, dto.notes);

      if (dto.decision === D.APPROVED) {
        await this.notifyMembers(m, students, 'Menunggu verifikasi fisik', PHYSICAL_NOTICE, 'ACHIEVEMENT_PENDING_PHYSICAL');
      } else if (dto.decision === D.REVISION) {
        await this.notifyMembers(m, students, 'Pengajuan perlu diperbaiki', `Pengajuan "${a.title}" perlu revisi: ${dto.notes}`, 'ACHIEVEMENT_REVISION');
      } else {
        await this.notifyMembers(m, students, 'Pengajuan ditolak', `Pengajuan "${a.title}" ditolak: ${dto.notes}`, 'ACHIEVEMENT_REJECTED');
      }
      await this.audit.log(admin.id, 'ACHIEVEMENT_SCREENED', 'achievements', a.id, { from, to: a.status, decision: dto.decision, corrections }, m);
      return { id: a.id, status: a.status, corrections };
    });
  }

  // --------------------------------------------------------------- physical
  async physical(admin: AuthUser, id: string, dto: PhysicalVerificationDto) {
    if (dto.decision === D.REVISION && !dto.notes?.trim()) throw new UnprocessableEntityException('Catatan wajib diisi untuk permintaan revisi');
    return this.ds.transaction(async (m) => {
      const a = await this.lock(m, id);
      if (a.status !== S.PENDING_PHYSICAL_VERIFICATION) throw new ConflictException('Pengajuan belum/tidak sedang menunggu pemeriksaan fisik');
      const students = await this.memberStudents(m, a.id);
      this.assertNotSelf(admin, students);

      await this.record(m, a, admin, VerificationType.PHYSICAL, dto.decision, dto.notes);
      if (dto.decision === D.REVISION) {
        a.status = S.NEEDS_REVISION;
        a.reviewNote = dto.notes ?? null;
        await m.save(a);
        await this.notifyMembers(m, students, 'Pengajuan perlu diperbaiki', `Hasil pemeriksaan fisik "${a.title}": ${dto.notes}`, 'ACHIEVEMENT_REVISION');
      }
      await this.audit.log(admin.id, 'ACHIEVEMENT_PHYSICAL_CHECKED', 'achievements', a.id, { decision: dto.decision }, m);
      return { id: a.id, status: a.status, physicalDecision: dto.decision };
    });
  }

  // ---------------------------------------------------------------- approve
  /** Satu-satunya jalan menuju VERIFIED dan pemberian EXP. Seluruhnya satu transaksi database. */
  async approve(admin: AuthUser, id: string, dto: ApproveDto) {
    return this.ds.transaction(async (m) => {
      const a = await this.lock(m, id); // row lock: dua approve bersamaan tidak bisa lolos keduanya
      if (a.status === S.VERIFIED) throw new ConflictException('Prestasi sudah disahkan');
      if (a.status !== S.PENDING_PHYSICAL_VERIFICATION) throw new ConflictException(`Prestasi tidak dapat disahkan dari status ${a.status}`);

      const history = await m.find(AchievementVerification, { where: { achievementId: a.id }, order: { createdAt: 'DESC' } });
      const lastPhysical = history.find((h) => h.verificationType === VerificationType.PHYSICAL);
      const lastScreeningOk = history.find((h) => h.verificationType === VerificationType.SCREENING && h.decision === D.APPROVED);
      if (!lastPhysical || lastPhysical.decision !== D.APPROVED || (lastScreeningOk && lastPhysical.createdAt < lastScreeningOk.createdAt)) {
        throw new UnprocessableEntityException('Pemeriksaan fisik sertifikat asli belum dicatat sebagai disetujui');
      }

      const students = await this.memberStudents(m, a.id);
      this.assertNotSelf(admin, students);

      a.status = S.VERIFIED;
      a.verifiedAt = new Date();
      a.reviewNote = null;
      await m.save(a);
      if (dto.notes) await this.record(m, a, admin, VerificationType.PHYSICAL, D.APPROVED, dto.notes);

      const award = await this.gamification.awardForAchievement(m, a, students.map((s) => s.id), admin.id);
      const expText = award.amountPerStudent > 0 ? `Kamu memperoleh ${award.amountPerStudent} EXP.` : 'Prestasi dicatat di Achievement Passport (tanpa EXP untuk peringkat ini).';
      await this.notifyMembers(m, students, 'Prestasi disahkan', `Prestasi "${a.title}" telah diverifikasi. ${expText}`, 'ACHIEVEMENT_VERIFIED');
      await this.audit.log(admin.id, 'ACHIEVEMENT_VERIFIED', 'achievements', a.id, { expPerStudent: award.amountPerStudent, students: students.length }, m);
      return { id: a.id, status: a.status, verifiedAt: a.verifiedAt, expPerStudent: award.amountPerStudent, awardedStudents: award.awarded.length };
    });
  }

  // ----------------------------------------------------------------- reject
  async reject(admin: AuthUser, id: string, dto: RejectDto) {
    return this.ds.transaction(async (m) => {
      const a = await this.lock(m, id);
      if (!OPEN_QUEUE.includes(a.status)) throw new ConflictException(`Pengajuan tidak dapat ditolak dari status ${a.status}`);
      const students = await this.memberStudents(m, a.id);
      this.assertNotSelf(admin, students);
      const type = a.status === S.PENDING_PHYSICAL_VERIFICATION ? VerificationType.PHYSICAL : VerificationType.SCREENING;
      const from = a.status;
      a.status = S.REJECTED;
      a.reviewNote = dto.reason;
      await m.save(a);
      await this.record(m, a, admin, type, D.REJECTED, dto.reason);
      await this.notifyMembers(m, students, 'Pengajuan ditolak', `Pengajuan "${a.title}" ditolak: ${dto.reason}`, 'ACHIEVEMENT_REJECTED');
      await this.audit.log(admin.id, 'ACHIEVEMENT_REJECTED', 'achievements', a.id, { from, reason: dto.reason }, m);
      return { id: a.id, status: a.status };
    });
  }

  /** Defense in depth: pemeriksa tidak boleh sekaligus pemilik prestasi. */
  private assertNotSelf(admin: AuthUser, students: Student[]) {
    if (students.some((s) => s.userId === admin.id)) throw new ForbiddenException('Tidak dapat memeriksa pengajuan milik sendiri');
  }
}
