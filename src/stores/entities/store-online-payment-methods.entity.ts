import {
  Column,
  Entity,
  ManyToOne,
  OneToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Store } from './store.entity';

@Entity()
export class StoreOnlinePaymentMethod {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 255, nullable: false })
  method: string;

  @ManyToOne(() => Store, (store) => store.onlinePaymentMethods, {
    onDelete: 'CASCADE',
  })
  store: Store;
}
