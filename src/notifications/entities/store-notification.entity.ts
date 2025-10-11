import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  OneToMany,
} from 'typeorm';
import { Store } from 'src/stores/entities/store.entity';
import { UserStoreNotificationStatus } from './user-store-notification-status.entity';

@Entity()
export class StoreNotification {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Store, { onDelete: 'CASCADE' })
  store: Store;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text' })
  body: string;

  @Column({ type: 'jsonb', nullable: true })
  data: any;

  @Column({ type: 'varchar', length: 50 })
  type: string; // 'order', 'invoice', 'system', 'promotion'

  @Column({ type: 'varchar', length: 255, nullable: true })
  icon: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  click_action: string;

  @Column({ type: 'integer', default: 0 })
  sent_count: number;

  @Column({ type: 'boolean', default: false })
  is_sent: boolean;

  @Column({ type: 'timestamp', nullable: true })
  sent_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @OneToMany(
    () => UserStoreNotificationStatus,
    (status) => status.notification,
    { cascade: true }
  )
  userNotificationStatuses: UserStoreNotificationStatus[];
}
