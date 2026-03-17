import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { PrinterService } from './printer.service';
import { PrinterController } from './printer.controller';
import { Invoice } from '../invoices/entities/invoice.entity';
import { InvoiceItem } from '../invoices/entities/invoice-item.entity';
import { Order } from '../orders/entities/order.entity';
import { OrderItem } from '../orders/entities/order-item.entity';
import { Store } from '../stores/entities/store.entity';
import { CustomersModule } from '../customers/customers.module';

@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forFeature([Invoice, InvoiceItem, Order, OrderItem, Store]),
    CustomersModule,
  ],
  controllers: [PrinterController],
  providers: [PrinterService],
})
export class PrinterModule {}

