import { Column, Entity, OneToMany, PrimaryGeneratedColumn } from 'typeorm';
import { Store } from './store.entity';

@Entity()
export class StoreBankDetail {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 255, nullable: false })
  account_number: number;

  @Column({ type: 'varchar', length: 255, nullable: false })
  account_holder_name: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  bank_name: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  branch_name: string;

  @Column({ type: 'text', nullable: true })
  address: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  ifsc_code: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  pan_number: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  upi_id: string;

  @OneToMany(() => Store, (store) => store.bankDetail)
  stores: Store[];
}
