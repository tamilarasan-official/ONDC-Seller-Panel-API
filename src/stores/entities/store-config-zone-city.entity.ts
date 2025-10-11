import { Entity, PrimaryGeneratedColumn, Column, ManyToOne } from 'typeorm';
import { StoreConfigZone } from './store-config-zone.entity';

@Entity()
export class StoreConfigZoneCity {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 255, nullable: false })
  name: string;

  @Column('text', { array: true, nullable: true })
  pincodes: string[];

  @Column({
    type: 'enum',
    enum: ['FREE', 'FIXED', 'API'],
    default: 'FREE',
  })
  charge_mode: string;

  @Column({ type: 'numeric', precision: 10, scale: 2, default: 0 })
  fixed_charge: number;

  @ManyToOne(() => StoreConfigZone, (zone) => zone.cities, {
    onDelete: 'CASCADE',
  })
  zone: StoreConfigZone;
}
