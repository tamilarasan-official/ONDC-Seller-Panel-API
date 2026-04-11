import { forwardRef, Module } from '@nestjs/common';
import { OrdersService } from './orders.service';
import { OrdersController } from './orders.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CustomerShippingAddress } from 'src/customers/entities/customer-shipping-address.entity';
import { Product } from 'src/products/entities/product.entity';
import { Store } from 'src/stores/entities/store.entity';
import { CustomerBillingAddress } from 'src/customers/entities/customer-billing-address.entity';
import { Order } from './entities/order.entity';
import { OrderItem } from './entities/order-item.entity';
import { Customer } from 'src/customers/entities/customer.entity';
import { OrderCancelReason } from 'src/order-cancel-reasons/entities/order-cancel-reason.entity';
import { InvoicesService } from 'src/invoices/invoices.service';
import { Invoice } from 'src/invoices/entities/invoice.entity';
import { InvoiceItem } from 'src/invoices/entities/invoice-item.entity';
import { InvoicesModule } from 'src/invoices/invoices.module';
import { OrderReturnReason } from 'src/order-return-reasons/entities/order-return-reason.entity';
import { ProductInventory } from 'src/products/entities/product-inventory.entity';
import { StockService } from 'src/shared/stock.service';
import { ProductVariant } from 'src/products/entities/product-variants.entity';
import { ProductAddon } from 'src/products/entities/product-addon.entity';
import { MailService } from 'src/shared/mail.service';
import { NotificationsModule } from 'src/notifications/notifications.module';
import { OndcModule } from 'src/ondc/ondc.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      CustomerShippingAddress,
      Product,
      Store,
      CustomerBillingAddress,
      Order,
      OrderItem,
      Customer,
      OrderCancelReason,
      Invoice,
      InvoiceItem,
      OrderReturnReason,
      ProductInventory,
      ProductVariant,
      ProductAddon,
    ]),
    forwardRef(() => InvoicesModule),
    forwardRef(() => NotificationsModule),
    forwardRef(() => OndcModule),
  ],
  controllers: [OrdersController],
  providers: [OrdersService, StockService, MailService],
  exports: [OrdersService],
})
export class OrdersModule {}
