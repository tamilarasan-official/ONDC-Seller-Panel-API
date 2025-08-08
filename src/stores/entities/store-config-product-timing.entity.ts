import { Entity, PrimaryGeneratedColumn, Column, ManyToOne } from 'typeorm';
import { StoreConfig } from './store-config.entity';

@Entity()
export class StoreConfigProductTimings {
    @PrimaryGeneratedColumn()
    id: number;

    @Column({ type: 'varchar' })
    name: string;

    @Column({ type: 'boolean', default: false })
    status: boolean;

    @Column({ type: 'time', nullable: true })
    start_time: string;

    @Column({ type: 'time', nullable: true })
    end_time: string;

    @ManyToOne(() => StoreConfig, (config) => config.productTimings, {
        onDelete: 'CASCADE',
    })
    config: StoreConfig;
}
