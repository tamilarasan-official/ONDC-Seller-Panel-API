import { forwardRef, Module } from '@nestjs/common';
import { InvoicesService } from './invoices.service';
import { InvoicesController } from './invoices.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Invoice } from './entities/invoice.entity';
import { InvoiceItem } from './entities/invoice-item.entity';
import { Order } from 'src/orders/entities/order.entity';
import { OrderItem } from 'src/orders/entities/order-item.entity';
import { OrderCancelReason } from 'src/order-cancel-reasons/entities/order-cancel-reason.entity';
import { OrderReturnReason } from 'src/order-return-reasons/entities/order-return-reason.entity';
import { OrdersModule } from 'src/orders/orders.module';
import { Product } from 'src/products/entities/product.entity';
import { ProductVariant } from 'src/products/entities/product-variants.entity';
import { ProductAddon } from 'src/products/entities/product-addon.entity';
import { NotificationsModule } from 'src/notifications/notifications.module';
import { ShiprocketModule } from 'src/shiprocket/shiprocket.module';
import { StoreShiprocketPickup } from 'src/stores/entities/store-shiprocket-pickup.entity';
import { Store } from 'src/stores/entities/store.entity';
import { OndcModule } from 'src/ondc/ondc.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Invoice,
      InvoiceItem,
      Order,
      OrderItem,
      OrderCancelReason,
      OrderReturnReason,
      Product,
      ProductVariant,
      ProductAddon,
      StoreShiprocketPickup,
      Store,
      Product
    ]),
    forwardRef(() => OrdersModule),
    forwardRef(() => NotificationsModule),
    forwardRef(() => ShiprocketModule),
    forwardRef(() => OndcModule),
  ],
  controllers: [InvoicesController],
  providers: [InvoicesService],
  exports: [InvoicesService],
})
export class InvoicesModule {}
