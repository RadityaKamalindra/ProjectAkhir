import { Check, Column, Entity, Index, JoinColumn, ManyToOne, Relation, Unique } from 'typeorm';
import { BaseEntity, TimestampedEntity } from '../common/base';
import { Student } from '../students/student.entity';
import { Competition } from '../competitions/competition.entity';
import { Team } from '../teams/team.entity';
import { User } from '../users/user.entity';
import {
  AchievementRank,
  AchievementStatus,
  CompetitionLevel,
  VerificationDecision,
  VerificationType,
} from '../common/enums';

@Entity('achievements')
@Check('"achievement_year" BETWEEN 2000 AND 2100')
export class Achievement extends TimestampedEntity {
  /** Siswa yang mengajukan (untuk tim: ketua tim). */
  @Index()
  @Column({ name: 'submitter_id', type: 'uuid' })
  submitterId: string;

  @ManyToOne(() => Student, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'submitter_id' })
  submitter: Relation<Student>;

  @Column({ name: 'competition_id', type: 'uuid', nullable: true })
  competitionId: string | null;

  @ManyToOne(() => Competition, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'competition_id' })
  competition: Relation<Competition> | null;

  @Column({ name: 'team_id', type: 'uuid', nullable: true })
  teamId: string | null;

  @ManyToOne(() => Team, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'team_id' })
  team: Relation<Team> | null;

  @Column()
  title: string;

  @Column({ type: 'varchar', nullable: true })
  organizer: string | null;

  @Column({ type: 'enum', enum: AchievementRank })
  rank: AchievementRank;

  @Column({ name: 'achievement_level', type: 'enum', enum: CompetitionLevel })
  achievementLevel: CompetitionLevel;

  @Column({ name: 'achievement_year', type: 'int' })
  achievementYear: number;

  @Index()
  @Column({ type: 'enum', enum: AchievementStatus, default: AchievementStatus.DRAFT })
  status: AchievementStatus;

  @Column({ name: 'submitted_at', type: 'timestamptz', nullable: true })
  submittedAt: Date | null;

  @Column({ name: 'verified_at', type: 'timestamptz', nullable: true })
  verifiedAt: Date | null;

  @Column({ name: 'review_note', type: 'text', nullable: true })
  reviewNote: string | null;
}

/** Siswa yang berhak atas sebuah prestasi (1 baris untuk individu, banyak untuk tim). */
@Entity('achievement_members')
@Unique(['achievementId', 'studentId'])
export class AchievementMember extends BaseEntity {
  @Index()
  @Column({ name: 'achievement_id', type: 'uuid' })
  achievementId: string;

  @ManyToOne(() => Achievement, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'achievement_id' })
  achievement: Relation<Achievement>;

  @Index()
  @Column({ name: 'student_id', type: 'uuid' })
  studentId: string;

  @ManyToOne(() => Student, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'student_id' })
  student: Relation<Student>;
}

@Entity('achievement_files')
export class AchievementFile extends BaseEntity {
  @Index()
  @Column({ name: 'achievement_id', type: 'uuid' })
  achievementId: string;

  @ManyToOne(() => Achievement, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'achievement_id' })
  achievement: Relation<Achievement>;

  @Column({ name: 'storage_path', type: 'text' })
  storagePath: string;

  @Column({ name: 'original_filename' })
  originalFilename: string;

  @Column({ name: 'mime_type' })
  mimeType: string;

  @Column({ name: 'file_size', type: 'bigint', transformer: { to: (v: number) => v, from: (v: string) => Number(v) } })
  fileSize: number;

  @Index()
  @Column({ name: 'sha256_hash' })
  sha256Hash: string;
}

@Entity('achievement_verifications')
export class AchievementVerification extends BaseEntity {
  @Index()
  @Column({ name: 'achievement_id', type: 'uuid' })
  achievementId: string;

  @ManyToOne(() => Achievement, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'achievement_id' })
  achievement: Relation<Achievement>;

  @Column({ name: 'verifier_user_id', type: 'uuid' })
  verifierUserId: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'verifier_user_id' })
  verifier: Relation<User>;

  @Column({ name: 'verification_type', type: 'enum', enum: VerificationType })
  verificationType: VerificationType;

  @Column({ type: 'enum', enum: VerificationDecision })
  decision: VerificationDecision;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ name: 'inspected_at', type: 'timestamptz' })
  inspectedAt: Date;
}
