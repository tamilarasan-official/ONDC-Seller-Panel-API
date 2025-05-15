import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from "typeorm";
import { Invoice } from "./invoice.entity";
import { OrderItem } from "src/orders/entities/order-item.entity";

@Entity()
export class InvoiceItem {

    @PrimaryGeneratedColumn()
    id: number;

    @ManyToOne(() => Invoice, (invoice) => invoice.invoice_items, {
        nullable: false,
        onDelete: 'CASCADE',
    })
    @JoinColumn({ name: 'invoice_id' })
    invoice: Invoice;

    @ManyToOne(() => OrderItem, {
        nullable: false,
    })
    order_item: OrderItem;

    @Column({ type: 'int', nullable: false })
    quantity: number;
}