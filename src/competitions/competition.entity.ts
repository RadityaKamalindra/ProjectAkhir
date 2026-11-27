import { Check, Column, Entity, Index, JoinColumn, ManyToOne, Relation } from 'typeorm';
import { TimestampedEntity } from '../common/base';
import { Category } from '../categories/category.entity';
import { User } from '../users/user.entity';
import { CompetitionLevel, CompetitionMode, CompetitionStatus, CompetitionType } from '../common/enums';

@Entity('competitions')
@Check('"min_team_size" <= "max_team_size"')
export class Competition extends TimestampedEntity {
  @Index()
  @Column({ name: 'category_id', type: 'uuid' })
  categoryId: string;

  @ManyToOne(() => Category, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'category_id' })
  category: Relation<Category>;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'created_by' })
  creator: Relation<User>;

  @Column()
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column()
  organizer: string;

  @Column({ name: 'competition_level', type: 'enum', enum: CompetitionLevel })
  competitionLevel: CompetitionLevel;

  @Column({ name: 'competition_type', type: 'enum', enum: CompetitionType, default: CompetitionType.INDIVIDUAL })
  competitionType: CompetitionType;

  @Column({ name: 'min_team_size', type: 'int', default: 1 })
  minTeamSize: number;

  @Column({ name: 'max_team_size', type: 'int', default: 1 })
  maxTeamSize: number;

  @Column({ type: 'enum', enum: CompetitionMode })
  mode: CompetitionMode;

  @Column({ name: 'registration_url', type: 'text' })
  registrationUrl: string;

  @Column({ name: 'source_url', type: 'text', nullable: true })
  sourceUrl: string | null;

  @Column({ name: 'registration_start', type: 'timestamptz', nullable: true })
  registrationStart: Date | null;

  @Index()
  @Column({ name: 'registration_deadline', type: 'timestamptz' })
  registrationDeadline: Date;

  @Column({ name: 'event_date', type: 'timestamptz', nullable: true })
  eventDate: Date | null;

  @Index()
  @Column({ type: 'enum', enum: CompetitionStatus, default: CompetitionStatus.DRAFT })
  status: CompetitionStatus;

  @Column({ name: 'admin_reviewed', type: 'boolean', default: false })
  adminReviewed: boolean;

  @Column({ name: 'official_link', type: 'boolean', default: false })
  officialLink: boolean;
}
