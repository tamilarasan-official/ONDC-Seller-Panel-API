import { Invoice } from "src/invoices/entities/invoice.entity";
import { Order } from "src/orders/entities/order.entity";
import { Store } from "src/stores/entities/store.entity";
import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";

@Entity()
export class AuditLog {

    @PrimaryGeneratedColumn()
    id: number;

    @Column({ type: 'varchar', length: 20, nullable: false })
    type: string;

    @ManyToOne(() => Store, {
        nullable: false,
        onDelete: 'CASCADE',
    })
    @JoinColumn({ name: 'store_id' })
    store: Store;

    @ManyToOne(() => Order, {
        nullable: false,
        onDelete: 'CASCADE'
    })
    @JoinColumn({ name: 'order_id' })
    order: Order;

    @ManyToOne(() => Invoice, {
        nullable: true,
        onDelete: 'CASCADE'
    })
    @JoinColumn({ name: 'invoice_id' })
    invoice: Invoice;

    @Column({ type: 'varchar', length: 50, nullable: false})
    status: string;

    @Column({ type: 'boolean', default: false })
    is_read: boolean;

    @CreateDateColumn()
    created_at: Date;

    @UpdateDateColumn()
    updated_at: Date;
}
