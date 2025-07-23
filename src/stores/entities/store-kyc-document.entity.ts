import { Column, Entity, OneToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Store } from './store.entity';

@Entity()
export class StoreKYCDocument {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'text', nullable: true })
  pan_card: string;

  @Column({ type: 'text', nullable: true })
  aadhar_card: string;

  @Column({ type: 'text', nullable: true })
  cancelled_cheque: string;

  @Column({ type: 'text', nullable: true })
  address_proof: string;

  @Column({ type: 'text', nullable: true })
  owner_pan_card: string;

  @Column({ type: 'text', nullable: true })
  store_front_image: string;

  @OneToOne(() => Store, (store) => store.kycDocument, {
    onDelete: 'CASCADE',
  })
  store: Store;
}
