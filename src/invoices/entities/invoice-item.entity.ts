import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from "typeorm";
import { Invoice } from "./invoice.entity";
import { OrderDetail } from "src/orders/entities/order-detail.entity";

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

    @ManyToOne(() => OrderDetail, (OrderDetail) => OrderDetail.invoice_items, {
        nullable: false,
        onDelete: 'CASCADE',
    })
    @JoinColumn({ name: 'order_item_id' })
    order_item: OrderDetail;

    @Column({ type: 'int', nullable: false })
    quantity: number;
}