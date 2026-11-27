import { Check, Column, Entity, Index, JoinColumn, ManyToOne, Relation, Unique } from 'typeorm';
import { BaseEntity } from '../common/base';
import { Student } from '../students/student.entity';
import { Achievement } from '../achievements/achievement.entity';
import { AchievementRank, CompetitionLevel, PointTransactionType } from '../common/enums';

@Entity('point_rules')
@Unique(['competitionLevel', 'achievementRank'])
@Check('"exp_amount" >= 0')
export class PointRule extends BaseEntity {
  @Column({ name: 'competition_level', type: 'enum', enum: CompetitionLevel })
  competitionLevel: CompetitionLevel;

  @Column({ name: 'achievement_rank', type: 'enum', enum: AchievementRank })
  achievementRank: AchievementRank;

  @Column({ name: 'exp_amount', type: 'int' })
  expAmount: number;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;
}

@Entity('point_transactions')
// Satu prestasi hanya boleh memberi satu AWARD per siswa, walau approval dipanggil berulang.
@Index('uq_point_award_once', ['achievementId', 'studentId'], {
  unique: true,
  where: `"transaction_type" = 'AWARD'`,
})
export class PointTransaction extends BaseEntity {
  @Index()
  @Column({ name: 'student_id', type: 'uuid' })
  studentId: string;

  @ManyToOne(() => Student, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'student_id' })
  student: Relation<Student>;

  @Column({ name: 'achievement_id', type: 'uuid', nullable: true })
  achievementId: string | null;

  @ManyToOne(() => Achievement, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'achievement_id' })
  achievement: Relation<Achievement> | null;

  @Column({ name: 'point_rule_id', type: 'uuid', nullable: true })
  pointRuleId: string | null;

  @ManyToOne(() => PointRule, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'point_rule_id' })
  pointRule: Relation<PointRule> | null;

  @Column({ type: 'int' })
  amount: number;

  @Column({ name: 'transaction_type', type: 'enum', enum: PointTransactionType })
  transactionType: PointTransactionType;

  @Column({ type: 'text', nullable: true })
  description: string | null;
}

@Entity('badges')
export class Badge extends BaseEntity {
  /** Kode stabil yang dipakai engine, mis. FIRST_ACHIEVEMENT */
  @Column({ unique: true })
  code: string;

  @Column()
  name: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ name: 'icon_url', type: 'text', nullable: true })
  iconUrl: string | null;

  /** Contoh: { "type": "VERIFIED_COUNT", "min": 1 } */
  @Column({ type: 'jsonb' })
  requirement: Record<string, any>;
}

@Entity('student_badges')
@Unique(['studentId', 'badgeId'])
export class StudentBadge extends BaseEntity {
  @Index()
  @Column({ name: 'student_id', type: 'uuid' })
  studentId: string;

  @ManyToOne(() => Student, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'student_id' })
  student: Relation<Student>;

  @Column({ name: 'badge_id', type: 'uuid' })
  badgeId: string;

  @ManyToOne(() => Badge, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'badge_id' })
  badge: Relation<Badge>;
}
