import { Column, Entity, OneToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Store } from './store.entity';

@Entity()
export class StoreTiming {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 255, nullable: false })
  opening_time: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  closing_time: string;

  @OneToOne(() => Store, (store) => store.timing, {
    onDelete: 'CASCADE',
  })
  store: Store;
}
