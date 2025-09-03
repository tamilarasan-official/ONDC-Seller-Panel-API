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

  @ManyToOne(() => StoreConfigZone, (zone) => zone.cities, {
    onDelete: 'CASCADE',
  })
  zone: StoreConfigZone;
}
