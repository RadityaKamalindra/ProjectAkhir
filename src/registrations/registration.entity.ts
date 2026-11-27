import { Column, Entity, Index, JoinColumn, ManyToOne, Relation, Unique } from 'typeorm';
import { BaseEntity } from '../common/base';
import { Student } from '../students/student.entity';
import { Competition } from '../competitions/competition.entity';
import { Team } from '../teams/team.entity';
import { RegistrationStatus } from '../common/enums';

@Entity('registrations')
@Unique(['studentId', 'competitionId'])
export class Registration extends BaseEntity {
  @Index()
  @Column({ name: 'student_id', type: 'uuid' })
  studentId: string;

  @ManyToOne(() => Student, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'student_id' })
  student: Relation<Student>;

  @Column({ name: 'competition_id', type: 'uuid' })
  competitionId: string;

  @ManyToOne(() => Competition, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'competition_id' })
  competition: Relation<Competition>;

  @Column({ name: 'team_id', type: 'uuid', nullable: true })
  teamId: string | null;

  @ManyToOne(() => Team, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'team_id' })
  team: Relation<Team> | null;

  @Column({ type: 'enum', enum: RegistrationStatus, default: RegistrationStatus.INTERESTED })
  status: RegistrationStatus;

  /** Pengakuan mandiri siswa, bukan bukti pendaftaran resmi dari penyelenggara. */
  @Column({ name: 'registered_at', type: 'timestamptz', nullable: true })
  registeredAt: Date | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;
}

@Entity('registration_status_history')
export class RegistrationStatusHistory extends BaseEntity {
  @Index()
  @Column({ name: 'registration_id', type: 'uuid' })
  registrationId: string;

  @ManyToOne(() => Registration, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'registration_id' })
  registration: Relation<Registration>;

  @Column({ name: 'from_status', type: 'enum', enum: RegistrationStatus, nullable: true })
  fromStatus: RegistrationStatus | null;

  @Column({ name: 'to_status', type: 'enum', enum: RegistrationStatus })
  toStatus: RegistrationStatus;
}
