import { Order } from "src/orders/entities/order.entity";
import { Column, CreateDateColumn, Entity, Generated, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";
import { InvoiceItem } from "./invoice-item.entity";
import { OrderCancelReason } from "src/order-cancel-reasons/entities/order-cancel-reason.entity";
import { OrderReturnReason } from "src/order-return-reasons/entities/order-return-reason.entity";

@Entity()
export class Invoice {

    @PrimaryGeneratedColumn()
    id: number;

    @Column({ type: 'varchar' })
    @Generated('uuid')
    code: string;

    @Column({ type: 'enum', enum: ['billed', 'cancelled', 'returned'], default: 'billed' })
    type: 'billed' | 'cancelled' | 'returned';

    @Column({ type: 'varchar', length: 255, nullable: false })
    status: string;

    @ManyToOne(() => Order, (order) => order.invoices, {
        nullable: false,
        onDelete: 'CASCADE',
    })
    @JoinColumn({ name: 'order_id' })
    order: Order;

    @OneToMany(() => InvoiceItem, (invoiceItem) => invoiceItem.invoice, {
        cascade: true,
        eager: true,
    })
    invoice_items: InvoiceItem[];

    @ManyToOne(() => OrderCancelReason, {
        nullable: true,
        onDelete: 'SET NULL',
    })
    @JoinColumn({ name: 'cancel_reason_id' })
    cancel_reason: OrderCancelReason;

    @ManyToOne(() => OrderReturnReason, {
        nullable: true,
        onDelete: 'SET NULL',
    })
    @JoinColumn({ name: 'return_reason_id' })
    return_reason: OrderReturnReason;
    
    @CreateDateColumn({ type: 'timestamp' })
    created_at: Date;

    @UpdateDateColumn({ type: 'timestamp' })
    updated_at: Date;

}
