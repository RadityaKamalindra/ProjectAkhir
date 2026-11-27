import { Column, Entity } from 'typeorm';
import { TimestampedEntity } from '../common/base';

/** Daftar identitas siswa resmi (NIS Yayasan + email sekolah) yang diimpor admin. */
@Entity('student_allowlist')
export class StudentAllowlist extends TimestampedEntity {
  @Column({ unique: true })
  nis: string;

  @Column({ name: 'school_email', unique: true })
  schoolEmail: string;

  @Column({ name: 'full_name' })
  fullName: string;

  @Column({ name: 'class_name' })
  className: string;

  @Column({ name: 'activation_code_hash', type: 'varchar', nullable: true, select: false })
  activationCodeHash: string | null;

  @Column({ name: 'activation_expires_at', type: 'timestamptz', nullable: true })
  activationExpiresAt: Date | null;

  @Column({ name: 'activation_attempts', type: 'int', default: 0 })
  activationAttempts: number;

  @Column({ name: 'activated_at', type: 'timestamptz', nullable: true })
  activatedAt: Date | null;
}
