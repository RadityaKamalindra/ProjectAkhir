import { Column, Entity, JoinColumn, ManyToOne, Relation, Unique } from 'typeorm';
import { BaseEntity } from '../common/base';
import { Student } from '../students/student.entity';
import { Competition } from './competition.entity';

@Entity('saved_competitions')
@Unique(['studentId', 'competitionId'])
export class SavedCompetition extends BaseEntity {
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
}
