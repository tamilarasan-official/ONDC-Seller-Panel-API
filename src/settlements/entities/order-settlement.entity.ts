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

export enum SettlementStatus {
    DRAFT = 'Draft',
    READY = 'Ready',
    INVOICED = 'Invoiced',
    DISBURSEMENT_IN_PROGRESS = 'Disbursement_In_Progress',
    PARTIALLY_SETTLED = 'Partially_Settled',
    SETTLED = 'Settled',
    VOIDED = 'Voided',
    FAILED = 'Failed',
}

@Entity('order_settlements')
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
    charges: number;

    @Column({ type: 'decimal', precision: 12, scale: 2, nullable: false })
    gross: number;

    @Column({ type: 'decimal', precision: 12, scale: 2, nullable: false })
    net_payout: number;

    @Column({ type: 'varchar', length: 50, default: 'Draft' })
    settlement_status: SettlementStatus;

    @Column({ type: 'varchar', length: 255, nullable: false })
    settled_by: string;

    @CreateDateColumn({ type: 'timestamp' })
    created_at: Date;

    @UpdateDateColumn({ type: 'timestamp' })
    updated_at: Date;
}
