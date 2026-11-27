import { Column, Entity, Index, JoinColumn, ManyToOne, Relation, Unique } from 'typeorm';
import { BaseEntity } from '../common/base';
import { Category } from '../categories/category.entity';
import { Student } from './student.entity';

@Entity('student_interests')
@Unique(['studentId', 'categoryId'])
export class StudentInterest extends BaseEntity {
  @Index()
  @Column({ name: 'student_id', type: 'uuid' })
  studentId: string;

  @ManyToOne(() => Student, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'student_id' })
  student: Relation<Student>;

  @Column({ name: 'category_id', type: 'uuid' })
  categoryId: string;

  @ManyToOne(() => Category, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'category_id' })
  category: Relation<Category>;

  /** 1 (sedikit tertarik) .. 5 (sangat tertarik) */
  @Column({ type: 'int', default: 3 })
  weight: number;
}
