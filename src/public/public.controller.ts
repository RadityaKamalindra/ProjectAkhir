import { Controller, Get, Header, NotFoundException, Param } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Repository } from 'typeorm';
import { AchievementStatus } from '../common/enums';
import { Public } from '../common/decorators';
import { levelFromExp } from '../students/students.service';
import { Student } from '../students/student.entity';
import { Achievement } from '../achievements/achievement.entity';
import { StudentBadge } from '../gamification/gamification.entities';

@ApiTags('Public')
@Controller('public')
export class PublicController {
  constructor(
    @InjectRepository(Student) private students: Repository<Student>,
    @InjectRepository(Achievement) private achievements: Repository<Achievement>,
    @InjectRepository(StudentBadge) private badges: Repository<StudentBadge>,
  ) {}

  @Public() @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Get('passport/:slug') @Header('Cache-Control', 'public, max-age=60')
  @ApiOperation({ summary: 'Achievement Passport publik (opt-in siswa). Tanpa NIS, email, file sertifikat, atau prestasi belum VERIFIED.' })
  async passport(@Param('slug') slug: string) {
    const notFound = new NotFoundException('Passport tidak ditemukan');
    if (!/^[A-Za-z0-9_-]{8,32}$/.test(slug)) throw notFound;
    const s = await this.students.findOne({ where: { publicSlug: slug, isPublic: true } });
    if (!s) throw notFound; // privat & tidak ada = respons identik

    const [achs, badges] = await Promise.all([
      this.achievements.createQueryBuilder('a')
        .innerJoin('achievement_members', 'm', 'm.achievement_id = a.id AND m.student_id = :sid', { sid: s.id })
        .leftJoinAndSelect('a.competition', 'c')
        .where('a.status = :st', { st: AchievementStatus.VERIFIED })
        .orderBy('a.achievementYear', 'DESC').addOrderBy('a.verifiedAt', 'DESC').getMany(),
      this.badges.find({ where: { studentId: s.id }, relations: { badge: true }, order: { createdAt: 'ASC' } }),
    ]);
    return {
      displayName: s.nickname || s.fullName,
      className: s.className,
      bio: s.bio,
      avatarUrl: s.avatarUrl,
      totalExp: s.totalExp,
      level: levelFromExp(s.totalExp),
      badges: badges.map((b) => ({ code: b.badge.code, name: b.badge.name, description: b.badge.description, iconUrl: b.badge.iconUrl, earnedAt: b.createdAt })),
      achievements: achs.map((a) => ({
        title: a.title, organizer: a.organizer, rank: a.rank, level: a.achievementLevel, year: a.achievementYear,
        competition: a.competition ? a.competition.title : null, verifiedAt: a.verifiedAt, isTeam: !!a.teamId,
      })),
    };
  }
}
