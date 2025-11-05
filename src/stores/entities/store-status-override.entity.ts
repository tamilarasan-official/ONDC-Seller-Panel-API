import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Store } from './store.entity';
import { User } from 'src/users/entities/user.entity';

@Entity('store_status_override')
export class StoreStatusOverride {
  @PrimaryColumn({ type: 'integer', name: 'store_id' })
  storeId: number;

  @Column({ type: 'text', nullable: false })
  state: 'ONLINE' | 'OFFLINE';

  @Column({ type: 'text', nullable: true })
  reason_code: string | null;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({ type: 'integer', nullable: false, default: 7200 })
  ttl_seconds: number;

  @Column({ type: 'timestamptz', nullable: false })
  @Index()
  expires_at: Date;

  @Column({ type: 'integer', nullable: true, name: 'actor_user_id' })
  actorUserId: number | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt: Date;

  @ManyToOne(() => Store, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'store_id' })
  store: Store;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'actor_user_id' })
  actorUser: User | null;
}

