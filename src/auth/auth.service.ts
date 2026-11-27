import { BadRequestException, ForbiddenException, Injectable, UnauthorizedException, HttpException, HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as argon2 from 'argon2';
import { randomInt, randomUUID, timingSafeEqual } from 'crypto';
import { DataSource, Repository } from 'typeorm';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { UserRole, UserStatus } from '../common/enums';
import { hmac, randomToken, sha256 } from '../common/utils';
import { MailService } from '../mail/mail.service';
import { Student } from '../students/student.entity';
import { StudentAllowlist } from '../students/student-allowlist.entity';
import { RefreshToken } from '../users/refresh-token.entity';
import { User } from '../users/user.entity';
import { ConfirmActivationDto, LoginDto, RequestActivationDto } from './dto/auth.dto';

const MAX_FAILED_LOGINS = 5;
const LOCK_MINUTES = 15;
const MAX_ACTIVATION_ATTEMPTS = 5;
const GENERIC_ACTIVATION_MSG = 'Jika NIS dan email sekolah cocok dengan data sekolah, kode aktivasi telah dikirim ke email tersebut.';

@Injectable()
export class AuthService {
  private readonly secret: string;
  private readonly domain: string;
  private readonly codeMinutes: number;
  private readonly refreshDays: number;
  /** Hash dummy untuk menyamakan waktu respons saat email tidak ditemukan. */
  private dummyHash: Promise<string>;

  constructor(
    cfg: ConfigService,
    private jwt: JwtService,
    private ds: DataSource,
    private mail: MailService,
    private audit: AuditLogsService,
    @InjectRepository(User) private users: Repository<User>,
    @InjectRepository(RefreshToken) private tokens: Repository<RefreshToken>,
    @InjectRepository(StudentAllowlist) private allowlist: Repository<StudentAllowlist>,
  ) {
    this.secret = cfg.getOrThrow('JWT_ACCESS_SECRET');
    this.domain = (cfg.get('SCHOOL_EMAIL_DOMAIN') || 'student.smktelkom-mlg.sch.id').toLowerCase();
    this.codeMinutes = Number(cfg.get('ACTIVATION_CODE_MINUTES') || 15);
    this.refreshDays = Number(cfg.get('REFRESH_TOKEN_DAYS') || 7);
    this.dummyHash = argon2.hash('dummy-password-for-timing', { type: argon2.argon2id });
  }

  // ---------------------------------------------------------------- aktivasi
  async requestActivation(dto: RequestActivationDto) {
    const entry = await this.findAllowlist(dto.nis, dto.email);
    if (entry && !entry.activatedAt) {
      const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
      await this.allowlist.update(entry.id, {
        activationCodeHash: hmac(this.secret, `${entry.id}:${code}`),
        activationExpiresAt: new Date(Date.now() + this.codeMinutes * 60_000),
        activationAttempts: 0,
      });
      await this.mail.sendActivationCode(entry.schoolEmail, code, this.codeMinutes);
      await this.audit.log(null, 'ACTIVATION_CODE_REQUESTED', 'student_allowlist', entry.id);
    }
    // Respons sama untuk data cocok/tidak cocok agar NIS tidak bisa ditebak (enumeration).
    return { message: GENERIC_ACTIVATION_MSG };
  }

  async confirmActivation(dto: ConfirmActivationDto) {
    const entry = await this.allowlist.createQueryBuilder('a')
      .addSelect('a.activationCodeHash')
      .where('a.nis = :nis AND a.schoolEmail = :email', { nis: dto.nis, email: dto.email })
      .getOne();
    const invalid = new BadRequestException('Kode aktivasi tidak valid atau sudah kedaluwarsa');
    if (!entry || entry.activatedAt || !entry.activationCodeHash || !entry.activationExpiresAt) throw invalid;
    if (entry.activationAttempts >= MAX_ACTIVATION_ATTEMPTS) {
      throw new HttpException('Terlalu banyak percobaan. Minta kode aktivasi baru.', HttpStatus.TOO_MANY_REQUESTS);
    }
    if (entry.activationExpiresAt.getTime() < Date.now()) throw invalid;

    const expected = Buffer.from(entry.activationCodeHash, 'hex');
    const given = Buffer.from(hmac(this.secret, `${entry.id}:${dto.code}`), 'hex');
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
      await this.allowlist.increment({ id: entry.id }, 'activationAttempts', 1);
      throw invalid;
    }

    const passwordHash = await argon2.hash(dto.password, { type: argon2.argon2id });
    const user = await this.ds.transaction(async (m) => {
      // Klaim allowlist secara atomik: hanya satu request yang boleh menang.
      const claimed = await m.createQueryBuilder().update(StudentAllowlist)
        .set({ activatedAt: new Date(), activationCodeHash: null, activationExpiresAt: null })
        .where('id = :id AND activated_at IS NULL', { id: entry.id }).execute();
      if (!claimed.affected) throw invalid;
      const u = await m.save(User, m.create(User, { email: entry.schoolEmail, passwordHash, role: UserRole.STUDENT, status: UserStatus.ACTIVE }));
      await m.save(Student, m.create(Student, { userId: u.id, studentNumber: entry.nis, fullName: entry.fullName, className: entry.className }));
      await this.audit.log(u.id, 'ACCOUNT_ACTIVATED', 'users', u.id, { nis: entry.nis }, m);
      return u;
    });
    return { id: user.id, email: user.email, message: 'Akun berhasil diaktifkan. Silakan login.' };
  }

  // ------------------------------------------------------------------- login
  async login(dto: LoginDto) {
    const user = await this.users.createQueryBuilder('u').addSelect('u.passwordHash').where('u.email = :email', { email: dto.email }).getOne();
    const fail = new UnauthorizedException('Email atau password salah');

    if (!user || !user.passwordHash) {
      await argon2.verify(await this.dummyHash, dto.password).catch(() => false);
      await this.audit.log(null, 'LOGIN_FAILED', 'users', undefined, { reason: 'unknown_account' });
      throw fail;
    }
    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      throw new HttpException('Akun terkunci sementara karena terlalu banyak percobaan. Coba lagi nanti.', HttpStatus.TOO_MANY_REQUESTS);
    }
    const ok = await argon2.verify(user.passwordHash, dto.password).catch(() => false);
    if (!ok) {
      const count = user.failedLoginCount + 1;
      const lock = count >= MAX_FAILED_LOGINS;
      await this.users.update(user.id, { failedLoginCount: lock ? 0 : count, lockedUntil: lock ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null });
      await this.audit.log(user.id, lock ? 'ACCOUNT_LOCKED' : 'LOGIN_FAILED', 'users', user.id);
      throw fail;
    }
    if (user.status !== UserStatus.ACTIVE) throw new ForbiddenException('Akun tidak aktif. Hubungi admin sekolah.');

    await this.users.update(user.id, { failedLoginCount: 0, lockedUntil: null });
    await this.audit.log(user.id, 'LOGIN_SUCCESS', 'users', user.id);
    return this.issueTokens(user, randomUUID());
  }

  // ----------------------------------------------------------------- refresh
  async refresh(refreshToken: string) {
    const stored = await this.tokens.findOne({ where: { tokenHash: sha256(refreshToken) } });
    if (!stored) throw new UnauthorizedException('Refresh token tidak valid');

    if (stored.revokedAt) {
      // Token lama dipakai ulang = kemungkinan dicuri. Cabut seluruh sesi (family).
      await this.revokeFamily(stored.familyId);
      await this.audit.log(stored.userId, 'REFRESH_TOKEN_REPLAY', 'users', stored.userId);
      throw new UnauthorizedException('Refresh token tidak valid');
    }
    if (stored.expiresAt.getTime() < Date.now()) throw new UnauthorizedException('Refresh token kedaluwarsa');

    // Cabut secara atomik; jika dua request balapan, hanya satu yang lolos.
    const res = await this.tokens.createQueryBuilder().update(RefreshToken).set({ revokedAt: new Date() })
      .where('id = :id AND revoked_at IS NULL', { id: stored.id }).execute();
    if (!res.affected) throw new UnauthorizedException('Refresh token tidak valid');

    const user = await this.users.findOne({ where: { id: stored.userId } });
    if (!user || user.status !== UserStatus.ACTIVE) throw new UnauthorizedException('Akun tidak aktif');
    return this.issueTokens(user, stored.familyId);
  }

  async logout(refreshToken: string) {
    const stored = await this.tokens.findOne({ where: { tokenHash: sha256(refreshToken) } });
    if (stored) {
      await this.revokeFamily(stored.familyId);
      await this.audit.log(stored.userId, 'LOGOUT', 'users', stored.userId);
    }
    return { message: 'Logout berhasil' };
  }

  // ----------------------------------------------------------------- helpers
  private async revokeFamily(familyId: string) {
    await this.tokens.createQueryBuilder().update(RefreshToken).set({ revokedAt: new Date() })
      .where('family_id = :familyId AND revoked_at IS NULL', { familyId }).execute();
  }

  private async issueTokens(user: User, familyId: string) {
    const accessToken = await this.jwt.signAsync({ sub: user.id, role: user.role });
    const refreshToken = randomToken();
    await this.tokens.insert({
      userId: user.id,
      tokenHash: sha256(refreshToken),
      familyId,
      expiresAt: new Date(Date.now() + this.refreshDays * 86_400_000),
    });
    return { accessToken, refreshToken, tokenType: 'Bearer', user: { id: user.id, email: user.email, role: user.role } };
  }

  private async findAllowlist(nis: string, email: string) {
    if (!email.endsWith('@' + this.domain)) return null;
    return this.allowlist.findOne({ where: { nis, schoolEmail: email } });
  }
}
