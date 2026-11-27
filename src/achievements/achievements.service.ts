import {
  BadRequestException, ConflictException, Injectable, NotFoundException, PayloadTooLargeException,
  UnprocessableEntityException, StreamableFile,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { DataSource, Repository } from 'typeorm';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import {
  AchievementStatus, CompetitionLevel, CompetitionStatus, CompetitionType, TeamMemberStatus, UserRole,
} from '../common/enums';
import { paginated } from '../common/pagination';
import { AuthUser } from '../common/types';
import { sha256 } from '../common/utils';
import { Competition } from '../competitions/competition.entity';
import { detectFileType, StorageService } from '../storage/storage.service';
import { Team, TeamMember } from '../teams/team.entity';
import {
  Achievement, AchievementFile, AchievementMember, AchievementVerification,
} from './achievement.entity';
import { CreateAchievementDto, MyAchievementsQueryDto, UpdateAchievementDto } from './achievements.dto';

export const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_FILES_PER_ACHIEVEMENT = 5;
const EDITABLE = [AchievementStatus.DRAFT, AchievementStatus.NEEDS_REVISION];

@Injectable()
export class AchievementsService {
  constructor(
    private ds: DataSource,
    private audit: AuditLogsService,
    private storage: StorageService,
    @InjectRepository(Achievement) private repo: Repository<Achievement>,
    @InjectRepository(AchievementMember) private members: Repository<AchievementMember>,
    @InjectRepository(AchievementFile) private files: Repository<AchievementFile>,
    @InjectRepository(AchievementVerification) private verifications: Repository<AchievementVerification>,
    @InjectRepository(Competition) private competitions: Repository<Competition>,
    @InjectRepository(Team) private teams: Repository<Team>,
    @InjectRepository(TeamMember) private teamMembers: Repository<TeamMember>,
  ) {}

  /** Mengambil prestasi hanya jika user adalah anggota/pengaju (atau admin). Selain itu 404. */
  async getAccessible(user: AuthUser, id: string) {
    const ach = await this.repo.findOne({ where: { id } });
    if (!ach) throw new NotFoundException('Prestasi tidak ditemukan');
    if (user.role === UserRole.ADMIN) return ach;
    const isMember = user.studentId && (await this.members.exists({ where: { achievementId: id, studentId: user.studentId } }));
    if (!isMember) throw new NotFoundException('Prestasi tidak ditemukan');
    return ach;
  }

  private async getOwned(studentId: string, id: string) {
    const ach = await this.repo.findOne({ where: { id, submitterId: studentId } });
    if (!ach) throw new NotFoundException('Prestasi tidak ditemukan');
    return ach;
  }

  // ----------------------------------------------------------------- create
  async create(studentId: string, dto: CreateAchievementDto) {
    let competition: Competition | null = null;
    let team: Team | null = null;
    let memberIds = [studentId];

    if (dto.teamId) {
      team = await this.teams.findOne({ where: { id: dto.teamId }, relations: { competition: true } });
      const mine = team && (await this.teamMembers.findOne({ where: { teamId: dto.teamId, studentId } }));
      if (!team || !mine || mine.status !== TeamMemberStatus.ACCEPTED) throw new NotFoundException('Tim tidak ditemukan');
      if (team.leaderId !== studentId) throw new UnprocessableEntityException('Hanya ketua tim yang dapat mengajukan prestasi tim');
      if (dto.competitionId && dto.competitionId !== team.competitionId) throw new UnprocessableEntityException('Tim tidak terdaftar pada kompetisi tersebut');
      competition = team.competition;
      const accepted = await this.teamMembers.find({ where: { teamId: team.id, status: TeamMemberStatus.ACCEPTED } });
      if (accepted.length < competition.minTeamSize) throw new UnprocessableEntityException(`Anggota tim belum mencukupi (minimal ${competition.minTeamSize})`);
      // Hanya anggota sah tim yang ikut: siswa tidak bisa "menempelkan" nama orang lain.
      memberIds = accepted.map((a) => a.studentId);
    } else if (dto.competitionId) {
      competition = await this.competitions.findOne({ where: { id: dto.competitionId } });
      if (!competition || competition.status === CompetitionStatus.DRAFT) throw new NotFoundException('Kompetisi tidak ditemukan');
      if (competition.competitionType === CompetitionType.TEAM) throw new BadRequestException('Kompetisi tim memerlukan teamId');
    }

    let level = dto.achievementLevel;
    if (competition) {
      if (level && level !== competition.competitionLevel) throw new UnprocessableEntityException('achievementLevel tidak sesuai dengan tingkat kompetisi');
      level = competition.competitionLevel;
    }
    if (!level) throw new BadRequestException('achievementLevel wajib diisi untuk lomba di luar katalog');

    // Cegah pengajuan ganda untuk prestasi yang sama (EXP ganda).
    const dupQb = this.repo.createQueryBuilder('a').where('a.status <> :rej', { rej: AchievementStatus.REJECTED });
    if (team) dupQb.andWhere('a.teamId = :tid', { tid: team.id });
    else if (competition) dupQb.andWhere('a.competitionId = :cid AND a.submitterId = :sid', { cid: competition.id, sid: studentId });
    else dupQb.andWhere('a.submitterId = :sid AND LOWER(a.title) = LOWER(:t) AND a.achievementYear = :y', { sid: studentId, t: dto.title, y: dto.achievementYear });
    if (await dupQb.getExists()) throw new ConflictException('Prestasi ini sudah pernah diajukan');

    const ach = await this.ds.transaction(async (m) => {
      const a = await m.save(Achievement, m.create(Achievement, {
        submitterId: studentId, competitionId: competition?.id ?? null, teamId: team?.id ?? null,
        title: dto.title, organizer: dto.organizer ?? competition?.organizer ?? null,
        rank: dto.rank, achievementLevel: level!, achievementYear: dto.achievementYear, status: AchievementStatus.DRAFT,
      }));
      await m.insert(AchievementMember, memberIds.map((sid) => ({ achievementId: a.id, studentId: sid })));
      await this.audit.log(studentId, 'ACHIEVEMENT_CREATED', 'achievements', a.id, { members: memberIds.length }, m);
      return a;
    });
    return this.detail({ id: studentId, role: UserRole.STUDENT, email: '', studentId }, ach.id);
  }

  async update(studentId: string, id: string, dto: UpdateAchievementDto) {
    const a = await this.getOwned(studentId, id);
    if (!EDITABLE.includes(a.status)) throw new ConflictException('Pengajuan tidak dapat diubah pada status ini');
    if (dto.achievementLevel && a.competitionId && dto.achievementLevel !== a.achievementLevel) {
      throw new UnprocessableEntityException('Tingkat mengikuti kompetisi yang dipilih dan tidak dapat diubah');
    }
    if (dto.title !== undefined) a.title = dto.title;
    if (dto.organizer !== undefined) a.organizer = dto.organizer || null;
    if (dto.rank !== undefined) a.rank = dto.rank;
    if (dto.achievementLevel !== undefined) a.achievementLevel = dto.achievementLevel;
    if (dto.achievementYear !== undefined) a.achievementYear = dto.achievementYear;
    await this.repo.save(a);
    await this.audit.log(studentId, 'ACHIEVEMENT_UPDATED', 'achievements', a.id, { fields: Object.keys(dto) });
    return a;
  }

  // ------------------------------------------------------------------ files
  async addFile(studentId: string, id: string, file: Express.Multer.File | undefined) {
    const a = await this.getOwned(studentId, id);
    if (!EDITABLE.includes(a.status)) throw new ConflictException('File tidak dapat ditambah pada status ini');
    if (!file || !file.buffer?.length) throw new BadRequestException('File wajib dilampirkan (field "file")');
    if (file.size > MAX_FILE_BYTES) throw new PayloadTooLargeException('Ukuran file maksimal 5 MB');
    if ((await this.files.count({ where: { achievementId: id } })) >= MAX_FILES_PER_ACHIEVEMENT) {
      throw new ConflictException(`Maksimal ${MAX_FILES_PER_ACHIEVEMENT} file per pengajuan`);
    }
    const type = detectFileType(file.buffer);
    if (!type) throw new UnprocessableEntityException('Format file tidak didukung. Hanya JPEG, PNG, atau PDF.');

    const hash = sha256(file.buffer);
    const storagePath = `achievements/${id}/${randomUUID()}.${type.ext}`; // nama acak, nama asli tidak dipakai di storage
    await this.storage.upload(storagePath, file.buffer, type.mime);
    const originalFilename = (file.originalname || 'sertifikat').replace(/[^\w.\- ]/g, '_').slice(0, 120);
    let saved: AchievementFile;
    try {
      saved = await this.files.save(this.files.create({ achievementId: id, storagePath, originalFilename, mimeType: type.mime, fileSize: file.size, sha256Hash: hash }));
    } catch (e) { await this.storage.remove(storagePath); throw e; }

    const dup = await this.files.createQueryBuilder('f').where('f.sha256Hash = :h AND f.achievementId <> :id', { h: hash, id }).getCount();
    await this.audit.log(studentId, 'ACHIEVEMENT_FILE_UPLOADED', 'achievements', id, { fileId: saved.id, duplicateHashElsewhere: dup > 0 });
    return this.fileView(saved);
  }

  async removeFile(studentId: string, id: string, fileId: string) {
    const a = await this.getOwned(studentId, id);
    if (!EDITABLE.includes(a.status)) throw new ConflictException('File tidak dapat dihapus pada status ini');
    const f = await this.files.findOne({ where: { id: fileId, achievementId: id } });
    if (!f) throw new NotFoundException('File tidak ditemukan');
    await this.files.delete(f.id);
    await this.storage.remove(f.storagePath);
    await this.audit.log(studentId, 'ACHIEVEMENT_FILE_REMOVED', 'achievements', id, { fileId });
    return { id: fileId };
  }

  async download(user: AuthUser, id: string, fileId: string) {
    await this.getAccessible(user, id);
    const f = await this.files.findOne({ where: { id: fileId, achievementId: id } });
    if (!f) throw new NotFoundException('File tidak ditemukan');
    await this.audit.log(user.id, 'ACHIEVEMENT_FILE_ACCESSED', 'achievements', id, { fileId });
    const res = await this.storage.access(f.storagePath);
    if ('url' in res) return res; // signed URL berumur pendek
    return new StreamableFile(res.buffer, { type: f.mimeType, disposition: `inline; filename="certificate-${f.id}"` });
  }

  // ----------------------------------------------------------------- submit
  async submit(studentId: string, id: string) {
    return this.ds.transaction(async (m) => {
      const a = await m.findOne(Achievement, { where: { id, submitterId: studentId }, lock: { mode: 'pessimistic_write' } });
      if (!a) throw new NotFoundException('Prestasi tidak ditemukan');
      if (!EDITABLE.includes(a.status)) throw new ConflictException('Pengajuan sudah dikirim');
      if ((await m.count(AchievementFile, { where: { achievementId: id } })) < 1) throw new UnprocessableEntityException('Unggah minimal satu bukti sertifikat sebelum mengirim');
      const from = a.status;
      a.status = AchievementStatus.SUBMITTED;
      a.submittedAt = new Date();
      a.reviewNote = null;
      await m.save(a);
      await this.audit.log(studentId, 'ACHIEVEMENT_SUBMITTED', 'achievements', id, { from }, m);
      return {
        id: a.id, status: a.status, submittedAt: a.submittedAt,
        message: 'Pengajuan prestasi berhasil dikirim dan sedang menunggu pemeriksaan. Prestasi belum disahkan dan EXP belum diberikan.',
      };
    });
  }

  // ------------------------------------------------------------------ reads
  private fileView(f: AchievementFile) {
    // storagePath sengaja tidak dikirim ke klien.
    return { id: f.id, originalFilename: f.originalFilename, mimeType: f.mimeType, fileSize: f.fileSize, uploadedAt: f.createdAt };
  }

  async mine(studentId: string, q: MyAchievementsQueryDto) {
    const qb = this.repo.createQueryBuilder('a')
      .innerJoin('achievement_members', 'm', 'm.achievement_id = a.id AND m.student_id = :studentId', { studentId })
      .leftJoinAndSelect('a.competition', 'c')
      .orderBy('a.createdAt', 'DESC').skip((q.page - 1) * q.limit).take(q.limit);
    if (q.status) qb.andWhere('a.status = :st', { st: q.status });
    const [items, total] = await qb.getManyAndCount();
    return paginated(items.map((a) => ({
      id: a.id, title: a.title, rank: a.rank, achievementLevel: a.achievementLevel, achievementYear: a.achievementYear,
      status: a.status, submittedAt: a.submittedAt, verifiedAt: a.verifiedAt, reviewNote: a.reviewNote,
      competition: a.competition ? { id: a.competition.id, title: a.competition.title } : null, teamId: a.teamId,
    })), total, q);
  }

  async detail(user: AuthUser, id: string) {
    const a = await this.getAccessible(user, id);
    const [files, verifs, mem] = await Promise.all([
      this.files.find({ where: { achievementId: id }, order: { createdAt: 'ASC' } }),
      this.verifications.find({ where: { achievementId: id }, order: { createdAt: 'ASC' } }),
      this.members.find({ where: { achievementId: id }, relations: { student: true } }),
    ]);
    return {
      id: a.id, title: a.title, organizer: a.organizer, rank: a.rank, achievementLevel: a.achievementLevel, achievementYear: a.achievementYear,
      status: a.status, submittedAt: a.submittedAt, verifiedAt: a.verifiedAt, reviewNote: a.reviewNote,
      competitionId: a.competitionId, teamId: a.teamId,
      members: mem.map((x) => ({ studentId: x.studentId, fullName: x.student.fullName, className: x.student.className })),
      files: files.map((f) => this.fileView(f)),
      // Identitas petugas tidak ditampilkan ke siswa; tersimpan di database & audit log.
      verifications: verifs.map((v) => ({ type: v.verificationType, decision: v.decision, notes: v.notes, inspectedAt: v.inspectedAt })),
    };
  }
}
