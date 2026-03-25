import { Module } from '@nestjs/common';
import { SettlementsService } from './settlements.service';
import { SettlementsController } from './settlements.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Settlement } from './entities/settlement.entity';
import { Store } from 'src/stores/entities/store.entity';
import { Order } from 'src/orders/entities/order.entity';
import { Invoice } from 'src/invoices/entities/invoice.entity';
import { InvoiceItem } from 'src/invoices/entities/invoice-item.entity';
import { StoreSettlementDetail } from './entities/store-settlement-details.entity';
import { StoreSettlement } from './entities/store-settlement.entity';
import { OrderSettlement } from './entities/order-settlement.entity';
import { MailService } from 'src/shared/mail.service';
import { OrganizationModule } from 'src/organization/organization.module';
import { SettlementSchedulerWorker } from './schedulers/settlement-scheduler.worker';

@Module({
  imports: [
    TypeOrmModule.forFeature([Settlement, Store, Order, Invoice, InvoiceItem, StoreSettlement, StoreSettlementDetail, OrderSettlement]),
    OrganizationModule,
  ],
  controllers: [SettlementsController],
  providers: [SettlementsService, MailService, SettlementSchedulerWorker],
  exports: [SettlementsService],
})
export class SettlementsModule {}
