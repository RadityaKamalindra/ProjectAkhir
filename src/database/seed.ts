/* Jalankan: npm run seed. Idempotent: aman dijalankan berulang. */
import 'reflect-metadata';
import * as argon2 from 'argon2';
import { DataSource } from 'typeorm';
import { Category } from '../categories/category.entity';
import { Competition } from '../competitions/competition.entity';
import {
  AchievementRank, CompetitionLevel, CompetitionMode, CompetitionStatus, CompetitionType, UserRole, UserStatus,
} from '../common/enums';
import { Badge, PointRule } from '../gamification/gamification.entities';
import { StudentAllowlist } from '../students/student-allowlist.entity';
import { User } from '../users/user.entity';
import { buildDataSourceOptions } from './data-source';

try { (process as any).loadEnvFile?.(); } catch { /* .env opsional */ }

const CATEGORIES = ['Informatika', 'Matematika', 'Data Science', 'Desain Grafis', 'Business Plan', 'Bahasa Inggris', 'Sains dan Teknologi'];

// Matriks EXP sesuai dokumen (ilustrasi awal; wajib disetujui sekolah).
const EXP: Record<CompetitionLevel, [number, number, number]> = {
  [CompetitionLevel.SEKOLAH]: [10, 8, 6],
  [CompetitionLevel.KOTA_KABUPATEN]: [25, 20, 15],
  [CompetitionLevel.PROVINSI]: [50, 40, 30],
  [CompetitionLevel.NASIONAL]: [100, 80, 60],
  [CompetitionLevel.INTERNASIONAL]: [200, 160, 120],
};

const BADGES = [
  { code: 'FIRST_ACHIEVEMENT', name: 'First Achievement', description: 'Prestasi pertama yang terverifikasi.', requirement: { type: 'VERIFIED_COUNT', min: 1 } },
  { code: 'COMPETITION_EXPLORER', name: 'Competition Explorer', description: 'Melacak 5 kompetisi.', requirement: { type: 'TRACKED_COUNT', min: 5 } },
  { code: 'CONSISTENT_COMPETITOR', name: 'Consistent Competitor', description: '3 prestasi terverifikasi.', requirement: { type: 'VERIFIED_COUNT', min: 3 } },
  { code: 'NATIONAL_COMPETITOR', name: 'National Competitor', description: 'Prestasi terverifikasi tingkat nasional.', requirement: { type: 'LEVEL_AT_LEAST', level: CompetitionLevel.NASIONAL } },
  { code: 'INTERNATIONAL_ACHIEVER', name: 'International Achiever', description: 'Prestasi terverifikasi tingkat internasional.', requirement: { type: 'LEVEL_AT_LEAST', level: CompetitionLevel.INTERNASIONAL } },
  { code: 'MATH_SPECIALIST', name: 'Mathematics Specialist', description: '2 prestasi terverifikasi di bidang Matematika.', requirement: { type: 'CATEGORY_COUNT', category: 'Matematika', min: 2 } },
  { code: 'INFORMATICS_SPECIALIST', name: 'Informatics Specialist', description: '2 prestasi terverifikasi di bidang Informatika.', requirement: { type: 'CATEGORY_COUNT', category: 'Informatika', min: 2 } },
];

async function main() {
  const isProd = process.env.NODE_ENV === 'production';
  const ds = new DataSource({ ...buildDataSourceOptions({ get: (k: string) => process.env[k] } as any), synchronize: process.env.DB_SYNCHRONIZE === 'true' });
  await ds.initialize();

  // Admin pertama
  const email = (process.env.SEED_ADMIN_EMAIL || '').toLowerCase();
  const pass = process.env.SEED_ADMIN_PASSWORD || '';
  let admin = email ? await ds.getRepository(User).findOne({ where: { email } }) : null;
  if (email && !admin) {
    if (pass.length < 12) throw new Error('SEED_ADMIN_PASSWORD minimal 12 karakter');
    admin = await ds.getRepository(User).save(ds.getRepository(User).create({
      email, passwordHash: await argon2.hash(pass, { type: argon2.argon2id }), role: UserRole.ADMIN, status: UserStatus.ACTIVE,
    }));
    console.log(`✔ Admin dibuat: ${email}  (tambah 2 admin lain: npm run create-admin -- <email> <password>)`);
  }

  // Kategori
  const catRepo = ds.getRepository(Category);
  for (const name of CATEGORIES) if (!(await catRepo.exists({ where: { name } }))) await catRepo.save(catRepo.create({ name }));

  // Aturan EXP
  const ruleRepo = ds.getRepository(PointRule);
  for (const [level, amounts] of Object.entries(EXP)) {
    for (const [i, rank] of [AchievementRank.JUARA_1, AchievementRank.JUARA_2, AchievementRank.JUARA_3].entries()) {
      const where = { competitionLevel: level as CompetitionLevel, achievementRank: rank };
      if (!(await ruleRepo.exists({ where }))) await ruleRepo.save(ruleRepo.create({ ...where, expAmount: amounts[i], isActive: true }));
    }
  }

  // Badge
  const badgeRepo = ds.getRepository(Badge);
  for (const b of BADGES) if (!(await badgeRepo.exists({ where: { code: b.code } }))) await badgeRepo.save(badgeRepo.create(b));

  // Data contoh: hanya di luar production
  if (!isProd && admin) {
    const cats = await catRepo.find();
    const byName = (n: string) => cats.find((c) => c.name === n)!.id;
    const compRepo = ds.getRepository(Competition);
    const day = 86_400_000;
    const samples = [
      { title: 'Lomba Web Development SMK Tingkat Kota', category: 'Informatika', organizer: 'Dinas Pendidikan Kota Malang', level: CompetitionLevel.KOTA_KABUPATEN, type: CompetitionType.INDIVIDUAL, mode: CompetitionMode.OFFLINE, deadline: 20 },
      { title: 'Olimpiade Sains Nasional Bidang Matematika', category: 'Matematika', organizer: 'Kemendikbudristek', level: CompetitionLevel.NASIONAL, type: CompetitionType.INDIVIDUAL, mode: CompetitionMode.HYBRID, deadline: 45 },
      { title: 'Hackathon Data Science Provinsi (Tim 2-4)', category: 'Data Science', organizer: 'Komunitas Data Jawa Timur', level: CompetitionLevel.PROVINSI, type: CompetitionType.TEAM, mode: CompetitionMode.ONLINE, deadline: 10, min: 2, max: 4 },
      { title: 'Business Plan Competition Pelajar', category: 'Business Plan', organizer: 'Universitas Brawijaya', level: CompetitionLevel.NASIONAL, type: CompetitionType.TEAM, mode: CompetitionMode.ONLINE, deadline: 30, min: 2, max: 3 },
    ];
    for (const s of samples) {
      if (await compRepo.exists({ where: { title: s.title } })) continue;
      await compRepo.save(compRepo.create({
        categoryId: byName(s.category), createdBy: admin.id, title: s.title, description: `Contoh data: ${s.title}.`, organizer: s.organizer,
        competitionLevel: s.level, competitionType: s.type, minTeamSize: s.min ?? 1, maxTeamSize: s.max ?? 1, mode: s.mode,
        registrationUrl: 'https://example.com/daftar', sourceUrl: 'https://example.com', registrationDeadline: new Date(Date.now() + s.deadline * day),
        eventDate: new Date(Date.now() + (s.deadline + 14) * day), status: CompetitionStatus.PUBLISHED, adminReviewed: true, officialLink: true,
      }));
    }
    const alRepo = ds.getRepository(StudentAllowlist);
    const demo = [
      { nis: '900000001', fullName: 'Siswa Demo Satu', className: 'XI RPL 1', schoolEmail: 'demo_satu_34rpl@student.smktelkom-mlg.sch.id' },
      { nis: '900000002', fullName: 'Siswa Demo Dua', className: 'XI RPL 1', schoolEmail: 'demo_dua_34rpl@student.smktelkom-mlg.sch.id' },
      { nis: '900000003', fullName: 'Siswa Demo Tiga', className: 'XI TKJ 2', schoolEmail: 'demo_tiga_34tkj@student.smktelkom-mlg.sch.id' },
    ];
    for (const d of demo) if (!(await alRepo.exists({ where: { nis: d.nis } }))) await alRepo.save(alRepo.create(d));
    console.log('✔ Data contoh (kompetisi + 3 siswa demo di allowlist) dibuat. Ini hanya untuk development.');
  }

  console.log('✔ Seed selesai.');
  await ds.destroy();
}
main().catch((e) => { console.error(e); process.exit(1); });
