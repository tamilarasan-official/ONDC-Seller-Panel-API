import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Invoice } from './invoice.entity';
import { OrderItem } from 'src/orders/entities/order-item.entity';
import { OrderReturnReason } from 'src/order-return-reasons/entities/order-return-reason.entity';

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

  @ManyToOne(() => OrderReturnReason, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'return_reason_id' })
  return_reason: OrderReturnReason;

  @Column({ type: 'varchar', length: 191, nullable: true })
  ttl_approval: string;

  @Column({ type: 'varchar', length: 191, nullable: true })
  ttl_reverseqc: string;

  @Column({ type: 'text', nullable: true })
  return_image: string;

  @Column({ type: 'integer', default: 0 })
  return_window: number;

  @Column({ type: 'boolean', default: false })
  is_returnable: boolean;

  @Column({ type: 'boolean', default: false })
  is_cancellable: boolean;
}
