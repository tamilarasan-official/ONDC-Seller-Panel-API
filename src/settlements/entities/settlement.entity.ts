import { Order } from "src/orders/entities/order.entity";
import { Store } from "src/stores/entities/store.entity";
import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";

@Entity()
export class Settlement {
    @PrimaryGeneratedColumn()
    id: number;

    @ManyToOne(() => Store, {
        onDelete: 'CASCADE',
    })
    @JoinColumn({ name: 'store_id' })
    store: Store;

    @ManyToOne(() => Order, {
        onDelete: 'CASCADE',
    })
    @JoinColumn({ name: 'order_id' })   
    order: Order;

    @Column({ type: 'varchar', length: 255 , nullable: false})
    transaction_log_id: string;

    @Column({ type: 'varchar', length: 255 , nullable: false})
    collector_app_id: string;

    @Column({ type: 'varchar', length: 255 , nullable: false})
    receiver_app_id: string;

    @Column({ type: 'varchar', length: 255 , nullable: false})
    state: string;

    @Column({ type: 'varchar', length: 255 , nullable: false})
    order_recon_status: string;

    @Column({ type: 'varchar', length: 255 , nullable: false})
    recon_status: string;

    @Column({ type: 'varchar', length: 255 , nullable: false})
    counter_party: string;

    @Column({ type: 'decimal', precision: 10, scale: 2, nullable: false})
    amount: number;
    
    @Column({ type: 'varchar', length: 255 , nullable: false})
    type: string;

    @Column({ type: 'varchar', length: 255 , nullable: false})
    status: string;

    @CreateDateColumn({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
    created_at: Date;

    @UpdateDateColumn({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
    updated_at: Date;
}
