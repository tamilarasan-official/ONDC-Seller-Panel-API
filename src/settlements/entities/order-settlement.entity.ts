import {
    Column,
    CreateDateColumn,
    Entity,
    ManyToOne,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';
import { Order } from '../../orders/entities/order.entity';

export enum SettledByType {
    BUYER = 'buyer',
    SELLER = 'seller',
    LOGISTICS = 'logistics',
    STORE = 'store',
}

@Entity('order_settlement')
export class OrderSettlement {
    @PrimaryGeneratedColumn()
    id: number;

    @ManyToOne(() => Order, (order) => order.id, {
        nullable: false,
        onDelete: 'CASCADE',
    })
    order: Order;

    @Column({ type: 'varchar', length: 255, nullable: false })
    payment_type: string;

    @Column({
        type: 'enum',
        enum: SettledByType,
        nullable: false,
    })
    settled_by_type: SettledByType;

    @Column({ type: 'decimal', precision: 12, scale: 2, nullable: false })
    tax_amount: number;

    @Column({ type: 'decimal', precision: 12, scale: 2, nullable: false, default: 0 })
    commission_amount: number;

    @Column({ type: 'decimal', precision: 12, scale: 2, nullable: false })
    gross: number;

    @Column({ type: 'decimal', precision: 12, scale: 2, nullable: false })
    net_payout: number;

    @Column({ type: 'decimal', precision: 12, scale: 2, nullable: false })
    tcs_amount: number;

    @Column({ name: 'settlement_status', type: 'varchar', length: 255, default: 'pending', nullable: false })
    settled_status: string;

    @Column({ type: 'varchar', length: 255, nullable: false })
    settled_by: string;

    @CreateDateColumn({ type: 'timestamp' })
    created_at: Date;

    @UpdateDateColumn({ type: 'timestamp' })
    updated_at: Date;
}
