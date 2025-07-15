import { Entity, OneToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Column } from 'typeorm';
import { Store } from './store.entity';

@Entity()
export class StoreAddress {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 20, nullable: false })
  phone_number: string;
  
  @Column({ type: 'varchar', length: 255, nullable: false, default: null })
  owner_name: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  email: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  address1: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  address2: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  address3: string;

  @Column({ type: 'varchar', length: 100, nullable: false })
  city: string;

  @Column({ type: 'varchar', length: 100, nullable: false })
  state: string;

  @Column({ type: 'varchar', length: 20, nullable: false })
  pincode: string;

  @Column({ type: 'varchar', length: 100, nullable: false })
  country: string;

  @Column({ type: 'text', nullable: false })
  formatted_address: string;

  @Column('decimal', { precision: 9, scale: 6, nullable: true })
  latitude: number;

  @Column('decimal', { precision: 9, scale: 6, nullable: true })
  longitude: number;

  @OneToOne(() => Store, (store) => store.address, {
    onDelete: 'CASCADE',
  })
  store: Store;

  @Column({ type: 'varchar', length: 20, nullable: false, default: null })
  owner_phone_number: string;

  @Column({ type: 'varchar', length: 255, nullable: false, default: null })
  owner_email: string;
}
