import { Column, Entity, Index, JoinColumn, ManyToOne, Relation } from 'typeorm';
import { BaseEntity } from '../common/base';
import { User } from '../users/user.entity';

@Entity('notifications')
export class Notification extends BaseEntity {
  @Index()
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: Relation<User>;

  @Column()
  title: string;

  @Column({ type: 'text' })
  message: string;

  @Column({ default: 'GENERAL' })
  type: string;

  @Column({ name: 'is_read', type: 'boolean', default: false })
  isRead: boolean;
}
