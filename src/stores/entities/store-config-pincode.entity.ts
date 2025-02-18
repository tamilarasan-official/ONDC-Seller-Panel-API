import {
  Column,
  Entity,
  ManyToOne,
  OneToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Store } from './store.entity';
import { StoreConfig } from './store-config.entity';

@Entity()
export class StoreConfigPincode {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 255, nullable: false })
  pincode: string;

  @ManyToOne(() => StoreConfig, (storeConfig) => storeConfig.pincodes, {
    onDelete: 'CASCADE',
  })
  config: StoreConfig;
}
