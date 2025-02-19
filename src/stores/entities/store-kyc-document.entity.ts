import { Column, Entity, OneToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Store } from './store.entity';

@Entity()
export class StoreKYCDocument {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 255, nullable: false })
  pan_card: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  aadhar_card: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  cancelled_cheque: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  address_proof: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  owner_pan_card: string;

  @OneToOne(() => Store, (store) => store.kycDocument, {
    onDelete: 'CASCADE',
  })
  store: Store;
}
