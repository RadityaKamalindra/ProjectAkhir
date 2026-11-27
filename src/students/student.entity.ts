import { Column, Entity, Index, JoinColumn, OneToOne, Relation } from 'typeorm';
import { TimestampedEntity } from '../common/base';
import { User } from '../users/user.entity';

@Entity('students')
export class Student extends TimestampedEntity {
  @Index({ unique: true })
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @OneToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: Relation<User>;

  @Column({ name: 'student_number', unique: true })
  studentNumber: string;

  @Column({ name: 'full_name' })
  fullName: string;

  @Column({ type: 'varchar', nullable: true })
  nickname: string | null;

  @Column({ name: 'class_name' })
  className: string;

  @Column({ name: 'avatar_url', type: 'text', nullable: true })
  avatarUrl: string | null;

  /** Cache. Sumber kebenaran: point_transactions. */
  @Column({ name: 'total_exp', type: 'int', default: 0 })
  totalExp: number;

  @Column({ name: 'is_public', type: 'boolean', default: false })
  isPublic: boolean;

  @Index({ unique: true, where: '"public_slug" IS NOT NULL' })
  @Column({ name: 'public_slug', type: 'varchar', nullable: true })
  publicSlug: string | null;

  @Column({ type: 'text', nullable: true })
  bio: string | null;
}
