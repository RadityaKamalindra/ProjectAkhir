import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { InjectRepository } from '@nestjs/typeorm';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { Repository } from 'typeorm';
import { UserRole, UserStatus } from '../common/enums';
import { AuthUser } from '../common/types';
import { Student } from '../students/student.entity';
import { User } from '../users/user.entity';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    cfg: ConfigService,
    @InjectRepository(User) private users: Repository<User>,
    @InjectRepository(Student) private students: Repository<Student>,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: cfg.getOrThrow<string>('JWT_ACCESS_SECRET'),
      algorithms: ['HS256'],
    });
  }

  /** Role & status dibaca ulang dari DB: akun yang di-suspend langsung kehilangan akses. */
  async validate(payload: { sub: string }): Promise<AuthUser> {
    const user = await this.users.findOne({ where: { id: payload.sub } });
    if (!user || user.status !== UserStatus.ACTIVE) throw new UnauthorizedException('Akun tidak aktif');
    let studentId: string | null = null;
    if (user.role === UserRole.STUDENT) {
      const s = await this.students.findOne({ where: { userId: user.id }, select: { id: true } });
      studentId = s?.id ?? null;
    }
    return { id: user.id, email: user.email, role: user.role, studentId };
  }
}
