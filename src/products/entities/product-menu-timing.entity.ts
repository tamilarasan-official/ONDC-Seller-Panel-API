import { Entity, PrimaryGeneratedColumn, ManyToOne, JoinColumn } from 'typeorm';
import { Product } from './product.entity';
import { StoreConfigProductTimings } from 'src/stores/entities/store-config-product-timing.entity';

@Entity('product_config_timings')
export class ProductConfigTiming {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Product, (product) => product.productConfigTimings, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @ManyToOne(() => StoreConfigProductTimings, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'timing_id' })
  timing: StoreConfigProductTimings;
}

