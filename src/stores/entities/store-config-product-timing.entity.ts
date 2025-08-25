import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, ManyToMany } from 'typeorm';
import { StoreConfig } from './store-config.entity';
import { Product } from 'src/products/entities/product.entity';

@Entity()
export class StoreConfigProductTimings {
    @PrimaryGeneratedColumn()
    id: number;

    @Column({ type: 'varchar' })
    name: string;

    @Column({ type: 'boolean', default: true })
    status: boolean;

    @Column({ type: 'time' })
    start_time: string;

    @Column({ type: 'time' })
    end_time: string;

    @ManyToOne(() => StoreConfig, (config) => config.productTimings, {
        onDelete: 'CASCADE',
    })
    config: StoreConfig;

    @ManyToMany(() => Product, (product) => product.productConfigTimings)
    products: Product[];
}
