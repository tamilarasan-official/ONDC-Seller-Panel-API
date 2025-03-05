import { Column, Entity, OneToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Store } from './store.entity';

@Entity()
export class StoreKYCDocument {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 255, nullable: true })
  pan_card: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  aadhar_card: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  cancelled_cheque: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  address_proof: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  owner_pan_card: string;

  @OneToOne(() => Store, (store) => store.kycDocument, {
    onDelete: 'CASCADE',
  })
  store: Store;
}
