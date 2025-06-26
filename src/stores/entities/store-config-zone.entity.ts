import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, OneToMany } from 'typeorm';
import { StoreConfig } from './store-config.entity';
import { StoreConfigZoneCity } from './store-config-zone-city.entity';

@Entity()
export class StoreConfigZone {
    @PrimaryGeneratedColumn()
    id: number;

    @Column({ type: 'varchar', length: 255, nullable: false })
    state: string;

    @OneToMany(() => StoreConfigZoneCity, (city) => city.zone, {
        cascade: true,
        eager: true,
    })
    cities: StoreConfigZoneCity[];

    @ManyToOne(() => StoreConfig, (storeConfig) => storeConfig.zones, {
        onDelete: 'CASCADE'
    })
    config: StoreConfig;
}