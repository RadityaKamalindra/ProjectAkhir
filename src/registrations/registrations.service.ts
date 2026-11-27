import { BadRequestException, ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { CompetitionStatus, CompetitionType, RegistrationStatus, TeamMemberStatus } from '../common/enums';
import { paginated, PaginationDto } from '../common/pagination';
import { Competition } from '../competitions/competition.entity';
import { TeamMember } from '../teams/team.entity';
import { Team } from '../teams/team.entity';
import { AdminRegistrationsQueryDto, CreateRegistrationDto, UpdateRegistrationStatusDto } from './registrations.dto';
import { Registration, RegistrationStatusHistory } from './registration.entity';

const S = RegistrationStatus;
export const ALLOWED_TRANSITIONS: Record<RegistrationStatus, RegistrationStatus[]> = {
  [S.INTERESTED]: [S.REGISTERED, S.WITHDRAWN],
  [S.REGISTERED]: [S.PREPARING, S.PARTICIPATING, S.WITHDRAWN],
  [S.PREPARING]: [S.PARTICIPATING, S.WITHDRAWN],
  [S.PARTICIPATING]: [S.FINISHED, S.WITHDRAWN],
  [S.FINISHED]: [],
  [S.WITHDRAWN]: [S.INTERESTED],
};

@Injectable()
export class RegistrationsService {
  constructor(
    private ds: DataSource,
    @InjectRepository(Registration) private repo: Repository<Registration>,
    @InjectRepository(RegistrationStatusHistory) private history: Repository<RegistrationStatusHistory>,
    @InjectRepository(Competition) private competitions: Repository<Competition>,
    @InjectRepository(Team) private teams: Repository<Team>,
    @InjectRepository(TeamMember) private members: Repository<TeamMember>,
  ) {}

  async create(studentId: string, dto: CreateRegistrationDto) {
    const comp = await this.competitions.findOne({ where: { id: dto.competitionId, status: CompetitionStatus.PUBLISHED } });
    if (!comp) throw new NotFoundException('Kompetisi tidak ditemukan');
    if (comp.competitionType === CompetitionType.TEAM) {
      if (!dto.teamId) throw new BadRequestException('teamId wajib untuk kompetisi tim');
      const team = await this.teams.findOne({ where: { id: dto.teamId } });
      const m = team && (await this.members.findOne({ where: { teamId: dto.teamId, studentId } }));
      if (!team || team.competitionId !== comp.id || !m || m.status !== TeamMemberStatus.ACCEPTED) {
        throw new UnprocessableEntityException('Kamu bukan anggota sah tim tersebut untuk kompetisi ini');
      }
    } else if (dto.teamId) {
      throw new BadRequestException('Kompetisi individu tidak memakai teamId');
    }
    if (await this.repo.exists({ where: { studentId, competitionId: comp.id } })) throw new ConflictException('Kamu sudah melacak kompetisi ini');

    return this.ds.transaction(async (m) => {
      const r = await m.save(Registration, m.create(Registration, {
        studentId, competitionId: comp.id, teamId: dto.teamId ?? null, notes: dto.notes ?? null, status: S.INTERESTED,
      }));
      await m.insert(RegistrationStatusHistory, { registrationId: r.id, fromStatus: null, toStatus: S.INTERESTED });
      return r;
    });
  }

  async mine(studentId: string, q: PaginationDto, status?: RegistrationStatus) {
    const qb = this.repo.createQueryBuilder('r').leftJoinAndSelect('r.competition', 'c').where('r.studentId = :studentId', { studentId })
      .orderBy('r.createdAt', 'DESC').skip((q.page - 1) * q.limit).take(q.limit);
    if (status) qb.andWhere('r.status = :status', { status });
    const [items, total] = await qb.getManyAndCount();
    return paginated(items, total, q);
  }

  async getOne(studentId: string, id: string) {
    // Kepemilikan di dalam query: milik siswa lain = 404 (BOLA/IDOR safe).
    const r = await this.repo.findOne({ where: { id, studentId }, relations: { competition: true } });
    if (!r) throw new NotFoundException('Data tracker tidak ditemukan');
    const history = await this.history.find({ where: { registrationId: id }, order: { createdAt: 'ASC' } });
    return { ...r, history };
  }

  async updateStatus(studentId: string, id: string, dto: UpdateRegistrationStatusDto) {
    return this.ds.transaction(async (m) => {
      const r = await m.findOne(Registration, { where: { id, studentId }, lock: { mode: 'pessimistic_write' } });
      if (!r) throw new NotFoundException('Data tracker tidak ditemukan');
      if (r.status === dto.status) throw new ConflictException('Status sudah sama');
      if (!ALLOWED_TRANSITIONS[r.status].includes(dto.status)) {
        throw new UnprocessableEntityException(`Perubahan status ${r.status} → ${dto.status} tidak diizinkan`);
      }
      const from = r.status;
      r.status = dto.status;
      if (dto.status === S.REGISTERED) r.registeredAt = new Date();
      if (dto.notes !== undefined) r.notes = dto.notes || null;
      await m.save(r);
      await m.insert(RegistrationStatusHistory, { registrationId: r.id, fromStatus: from, toStatus: dto.status });
      return r;
    });
  }

  // ------------------------------------------------------------------ admin
  async adminList(q: AdminRegistrationsQueryDto) {
    const qb = this.repo.createQueryBuilder('r').innerJoinAndSelect('r.student', 's').innerJoinAndSelect('r.competition', 'c')
      .orderBy('r.createdAt', 'DESC').skip((q.page - 1) * q.limit).take(q.limit);
    if (q.competitionId) qb.andWhere('r.competitionId = :cid', { cid: q.competitionId });
    if (q.status) qb.andWhere('r.status = :st', { st: q.status });
    const [rows, total] = await qb.getManyAndCount();
    const items = rows.map((r) => ({
      id: r.id, status: r.status, registeredAt: r.registeredAt, teamId: r.teamId,
      student: { id: r.student.id, fullName: r.student.fullName, className: r.student.className },
      competition: { id: r.competition.id, title: r.competition.title },
    }));
    return paginated(items, total, q);
  }
}
