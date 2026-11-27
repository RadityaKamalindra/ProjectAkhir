import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { CompetitionStatus, CompetitionType, TeamMemberRole, TeamMemberStatus } from '../common/enums';
import { Achievement } from '../achievements/achievement.entity';
import { Competition } from '../competitions/competition.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { Student } from '../students/student.entity';
import { Team, TeamMember } from './team.entity';
import { CreateTeamDto } from './teams.dto';

@Injectable()
export class TeamsService {
  constructor(
    private ds: DataSource,
    private audit: AuditLogsService,
    private notif: NotificationsService,
    @InjectRepository(Team) private teams: Repository<Team>,
    @InjectRepository(TeamMember) private members: Repository<TeamMember>,
    @InjectRepository(Competition) private competitions: Repository<Competition>,
    @InjectRepository(Student) private students: Repository<Student>,
    @InjectRepository(Achievement) private achievements: Repository<Achievement>,
  ) {}

  private async membership(studentId: string, teamId: string) {
    return this.members.findOne({ where: { teamId, studentId } });
  }

  /** Siswa sudah ada (diterima/diundang) di tim lain pada kompetisi yang sama? */
  private async inOtherTeam(studentId: string, competitionId: string, exceptTeamId?: string) {
    const rows = await this.members.createQueryBuilder('m').innerJoin('m.team', 't')
      .where('m.studentId = :studentId AND t.competitionId = :competitionId AND m.status IN (:...st)', {
        studentId, competitionId, st: [TeamMemberStatus.ACCEPTED, TeamMemberStatus.INVITED],
      }).getMany();
    return rows.some((r) => r.teamId !== exceptTeamId);
  }

  async create(studentId: string, dto: CreateTeamDto) {
    const comp = await this.competitions.findOne({ where: { id: dto.competitionId, status: CompetitionStatus.PUBLISHED } });
    if (!comp) throw new NotFoundException('Kompetisi tidak ditemukan');
    if (comp.competitionType !== CompetitionType.TEAM) throw new BadRequestException('Kompetisi ini bukan kompetisi tim');
    if (await this.inOtherTeam(studentId, comp.id)) throw new ConflictException('Kamu sudah tergabung (atau diundang) di tim lain untuk kompetisi ini');
    const team = await this.ds.transaction(async (m) => {
      const t = await m.save(Team, m.create(Team, { competitionId: comp.id, name: dto.name, leaderId: studentId }));
      await m.save(TeamMember, m.create(TeamMember, { teamId: t.id, studentId, role: TeamMemberRole.LEADER, status: TeamMemberStatus.ACCEPTED }));
      return t;
    });
    return this.getOne(studentId, team.id);
  }

  async getOne(studentId: string, teamId: string) {
    const mine = await this.membership(studentId, teamId);
    if (!mine) throw new NotFoundException('Tim tidak ditemukan');
    const team = await this.teams.findOne({ where: { id: teamId }, relations: { competition: true } });
    const mem = await this.members.find({ where: { teamId }, relations: { student: true }, order: { createdAt: 'ASC' } });
    return {
      id: team!.id, name: team!.name, leaderId: team!.leaderId,
      competition: { id: team!.competition.id, title: team!.competition.title, minTeamSize: team!.competition.minTeamSize, maxTeamSize: team!.competition.maxTeamSize },
      myStatus: mine.status,
      // NIS dan email anggota tidak ditampilkan; cukup nama & kelas.
      members: mem.map((x) => ({ studentId: x.studentId, fullName: x.student.fullName, className: x.student.className, role: x.role, status: x.status })),
    };
  }

  async mine(studentId: string) {
    const ms = await this.members.find({ where: { studentId, status: In([TeamMemberStatus.ACCEPTED, TeamMemberStatus.INVITED]) }, relations: { team: { competition: true } } });
    return ms.map((m) => ({ teamId: m.teamId, name: m.team.name, competitionId: m.team.competitionId, competitionTitle: m.team.competition.title, role: m.role, status: m.status }));
  }

  async invite(studentId: string, teamId: string, nis: string) {
    const team = await this.teams.findOne({ where: { id: teamId }, relations: { competition: true } });
    const mine = team && (await this.membership(studentId, teamId));
    if (!team || !mine) throw new NotFoundException('Tim tidak ditemukan');
    if (team.leaderId !== studentId) throw new ForbiddenException('Hanya ketua tim yang dapat mengundang anggota');
    if (await this.achievements.exists({ where: { teamId } })) throw new ConflictException('Anggota tim dikunci karena sudah ada pengajuan prestasi');

    const target = await this.students.findOne({ where: { studentNumber: nis }, relations: { user: true } });
    if (!target) throw new NotFoundException('Siswa dengan NIS tersebut belum terdaftar di CompeteHub');
    if (target.id === studentId) throw new BadRequestException('Tidak dapat mengundang diri sendiri');
    if (await this.inOtherTeam(target.id, team.competitionId, teamId)) throw new ConflictException('Siswa tersebut sudah berada di tim lain untuk kompetisi ini');

    const active = await this.members.count({ where: { teamId, status: In([TeamMemberStatus.ACCEPTED, TeamMemberStatus.INVITED]) } });
    if (active >= team.competition.maxTeamSize) throw new ConflictException(`Tim sudah penuh (maksimal ${team.competition.maxTeamSize} anggota)`);

    const existing = await this.membership(target.id, teamId);
    if (existing && existing.status !== TeamMemberStatus.DECLINED) throw new ConflictException('Siswa sudah diundang / sudah menjadi anggota');
    if (existing) { existing.status = TeamMemberStatus.INVITED; await this.members.save(existing); }
    else await this.members.save(this.members.create({ teamId, studentId: target.id, role: TeamMemberRole.MEMBER, status: TeamMemberStatus.INVITED }));

    await this.notif.create(target.userId, 'Undangan tim', `Kamu diundang bergabung ke tim "${team.name}" untuk kompetisi "${team.competition.title}".`, 'TEAM_INVITE');
    return { teamId, invited: { fullName: target.fullName, className: target.className } };
  }

  async respond(studentId: string, teamId: string, accept: boolean) {
    const m = await this.membership(studentId, teamId);
    if (!m || m.status !== TeamMemberStatus.INVITED) throw new NotFoundException('Undangan tidak ditemukan');
    const team = await this.teams.findOne({ where: { id: teamId }, relations: { competition: true, leader: true } });
    if (!team) throw new NotFoundException('Tim tidak ditemukan');
    if (accept) {
      if (await this.inOtherTeam(studentId, team.competitionId, teamId)) throw new ConflictException('Kamu sudah berada di tim lain untuk kompetisi ini');
      const accepted = await this.members.count({ where: { teamId, status: TeamMemberStatus.ACCEPTED } });
      if (accepted >= team.competition.maxTeamSize) throw new ConflictException('Tim sudah penuh');
    }
    m.status = accept ? TeamMemberStatus.ACCEPTED : TeamMemberStatus.DECLINED;
    await this.members.save(m);
    const me = await this.students.findOne({ where: { id: studentId } });
    await this.notif.create(team.leader.userId, 'Respons undangan tim', `${me!.fullName} ${accept ? 'menerima' : 'menolak'} undangan ke tim "${team.name}".`, 'TEAM_INVITE_RESPONSE');
    return { teamId, status: m.status };
  }

  async removeMember(actorId: string, teamId: string, targetStudentId: string) {
    const team = await this.teams.findOne({ where: { id: teamId } });
    const actor = team && (await this.membership(actorId, teamId));
    if (!team || !actor) throw new NotFoundException('Tim tidak ditemukan');
    const target = await this.membership(targetStudentId, teamId);
    if (!target) throw new NotFoundException('Anggota tidak ditemukan');
    if (target.role === TeamMemberRole.LEADER) throw new BadRequestException('Ketua tidak dapat dikeluarkan. Hapus tim bila perlu.');
    if (actorId !== team.leaderId && actorId !== targetStudentId) throw new ForbiddenException('Tidak diizinkan');
    if (await this.achievements.exists({ where: { teamId } })) throw new ConflictException('Anggota tim dikunci karena sudah ada pengajuan prestasi');
    await this.members.delete(target.id);
    return { teamId, removed: targetStudentId };
  }

  async remove(studentId: string, teamId: string) {
    const team = await this.teams.findOne({ where: { id: teamId } });
    if (!team || !(await this.membership(studentId, teamId))) throw new NotFoundException('Tim tidak ditemukan');
    if (team.leaderId !== studentId) throw new ForbiddenException('Hanya ketua tim yang dapat menghapus tim');
    if (await this.achievements.exists({ where: { teamId } })) throw new ConflictException('Tim tidak dapat dihapus karena sudah ada pengajuan prestasi');
    await this.teams.delete(teamId);
    await this.audit.log(studentId, 'TEAM_DELETED', 'teams', teamId);
    return { id: teamId };
  }
}
