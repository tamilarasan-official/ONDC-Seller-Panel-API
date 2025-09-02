import {
    Column,
    CreateDateColumn,
    Entity,
    ManyToOne,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';
import { Order } from './order.entity';

export enum SettledByType {
    BUYER = 'buyer',
    SELLER = 'seller',
    LOGISTICS = 'logistics',
    STORE = 'store',
}

@Entity()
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

    @Column({ type: 'decimal', precision: 10, scale: 2, nullable: false })
    charges: number;

    @Column({ type: 'varchar', length: 255, nullable: false })
    settlement_status: string;

    @Column({ type: 'varchar', length: 255, nullable: false })
    settled_by: string;

    @CreateDateColumn({ type: 'timestamp' })
    created_at: Date;

    @UpdateDateColumn({ type: 'timestamp' })
    updated_at: Date;
}
