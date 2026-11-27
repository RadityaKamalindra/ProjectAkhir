import { Column, Entity, Index, JoinColumn, ManyToOne, Relation, Unique } from 'typeorm';
import { BaseEntity, TimestampedEntity } from '../common/base';
import { Competition } from '../competitions/competition.entity';
import { Student } from '../students/student.entity';
import { TeamMemberRole, TeamMemberStatus } from '../common/enums';

@Entity('teams')
export class Team extends TimestampedEntity {
  @Index()
  @Column({ name: 'competition_id', type: 'uuid' })
  competitionId: string;

  @ManyToOne(() => Competition, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'competition_id' })
  competition: Relation<Competition>;

  @Column()
  name: string;

  @Column({ name: 'leader_id', type: 'uuid' })
  leaderId: string;

  @ManyToOne(() => Student, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'leader_id' })
  leader: Relation<Student>;
}

@Entity('team_members')
@Unique(['teamId', 'studentId'])
export class TeamMember extends BaseEntity {
  @Index()
  @Column({ name: 'team_id', type: 'uuid' })
  teamId: string;

  @ManyToOne(() => Team, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'team_id' })
  team: Relation<Team>;

  @Index()
  @Column({ name: 'student_id', type: 'uuid' })
  studentId: string;

  @ManyToOne(() => Student, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'student_id' })
  student: Relation<Student>;

  @Column({ type: 'enum', enum: TeamMemberRole, default: TeamMemberRole.MEMBER })
  role: TeamMemberRole;

  @Column({ type: 'enum', enum: TeamMemberStatus, default: TeamMemberStatus.INVITED })
  status: TeamMemberStatus;
}
