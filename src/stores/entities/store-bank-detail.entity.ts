import { Column, Entity, OneToOne, PrimaryGeneratedColumn } from 'typeorm';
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

  @Column({ type: 'varchar', length: 255, nullable: false })
  branch_name: string;

  @Column({ type: 'text', nullable: false })
  address: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  ifsc_code: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  pan_number: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  upi_id: string;

  @OneToOne(() => Store, (store) => store.bankDetail, {
    onDelete: 'CASCADE',
  })
  store: Store;
}
