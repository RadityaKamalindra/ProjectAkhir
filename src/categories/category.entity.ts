import { Column, Entity } from 'typeorm';
import { BaseEntity } from '../common/base';

@Entity('categories')
export class Category extends BaseEntity {
  @Column({ unique: true })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;
}
