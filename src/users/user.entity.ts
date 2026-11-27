import { Column, Entity } from 'typeorm';
import { TimestampedEntity } from '../common/base';
import { UserRole, UserStatus } from '../common/enums';

@Entity('users')
export class User extends TimestampedEntity {
  @Column({ unique: true })
  email: string;

  /** null jika akun belum diaktifkan */
  @Column({ name: 'password_hash', type: 'varchar', nullable: true, select: false })
  passwordHash: string | null;

  @Column({ type: 'enum', enum: UserRole, default: UserRole.STUDENT })
  role: UserRole;

  @Column({ type: 'enum', enum: UserStatus, default: UserStatus.PENDING })
  status: UserStatus;

  @Column({ name: 'failed_login_count', type: 'int', default: 0 })
  failedLoginCount: number;

  @Column({ name: 'locked_until', type: 'timestamptz', nullable: true })
  lockedUntil: Date | null;
}
