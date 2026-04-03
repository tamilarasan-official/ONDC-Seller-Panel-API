import { Module } from '@nestjs/common';
import { StoresService } from './stores.service';
import { StoresController } from './stores.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Category } from 'src/category/entities/category.entity';
import { Store } from './entities/store.entity';
import { StoreKYCDocument } from './entities/store-kyc-document.entity';
import { StoreTiming } from './entities/store-timing.entity';
import { StoreHoliday } from './entities/store-holiday.entity';
import { StoreAvailableDay } from './entities/store-available-day.entity';
import { StoreConfig } from './entities/store-config.entity';
import { StoreConfigPincode } from './entities/store-config-pincode.entity';
import { StoreAddress } from './entities/store-address.entity';
import { StoreBankDetail } from './entities/store-bank-detail.entity';
import { MailService } from 'src/shared/mail.service';
import { DataSource } from 'typeorm';
import { StoreDeliveryCharge } from './entities/store-delivery-charge.entity';
import { StoreDeliveryChargeType } from './entities/store-delivery-charge-type.entity';
import { StorePaymentMethod } from './entities/store-payment-method.entity';
import { UploadService } from 'src/shared/upload.service';
import { UsersModule } from 'src/users/users.module';
import { StoreConfigZone } from './entities/store-config-zone.entity';
import { StoreConfigZoneCity } from './entities/store-config-zone-city.entity';
import { Location } from 'src/locations/entities/location.entity';
import { StoreConfigProductTimings } from './entities/store-config-product-timing.entity';
import { User } from 'src/users/entities/user.entity';
import { Role } from 'src/roles/entities/role.entity';
import { UserStore } from 'src/users/entities/user-store.entity';
import { ProductCategory } from 'src/product-categories/entities/product-category.entity';
import { StoreStateService } from './store-state.service';
import { StoreStateController } from './store-state.controller';
import { StoreStatusOverride } from './entities/store-status-override.entity';
import { StoreShiprocketPickup } from './entities/store-shiprocket-pickup.entity';
import { StoreOperationalState } from './entities/store-operational-state.entity';
import { StoreOutboxEvent } from './entities/store-outbox-event.entity';
import { StoreWebhookOutbox } from './entities/store-webhook-outbox.entity';
import { StoreEventsPublisher } from './publishers/store-events.publisher';
import { StoreOutboxService } from './outbox/store-outbox.service';
import { StoreStateSchedulerWorker } from './schedulers/store-state-scheduler.worker';
import { StoreWebhookOutboxWorker } from './schedulers/store-webhook-outbox.worker';
import { Review } from 'src/reviews/entities/review.entity';
import { WorkerDatabaseModule } from './database/worker-database.module';
import { Organization } from 'src/organization/entities/organization.entity';
import { SettlementsModule } from 'src/settlements/settlements.module';
import { OndcService } from 'src/ondc/ondc.service';
import { Product } from 'src/products/entities/product.entity';
import { Order } from 'src/orders/entities/order.entity';
import { Invoice } from 'src/invoices/entities/invoice.entity';
import { AuditLog } from 'src/audit-logs/entities/audit-log.entity';
import { OndcTransactionLog, OndcTransactionLogSchema } from 'src/ondc/schemas/ondc-transaction-log.schema';
import { City, CitySchema } from 'src/ondc/schemas/city.schema';
import { MongooseModule } from '@nestjs/mongoose';
import { OndcModule } from 'src/ondc/ondc.module';
import { CatalogTaxPolicyModule } from 'src/catalog-tax-policy/catalog-tax-policy.module';

@Module({
  imports: [
    WorkerDatabaseModule, // Import worker database module for separate connection pool
    SettlementsModule,
    TypeOrmModule.forFeature([
      Category,
      Store,
      StoreKYCDocument,
      StoreTiming,
      StoreHoliday,
      StoreAvailableDay,
      StoreConfig,
      StoreConfigPincode,
      StoreAddress,
      StoreBankDetail,
      StoreDeliveryCharge,
      StoreDeliveryChargeType,
      StorePaymentMethod,
      StoreConfigZone,
      StoreConfigZoneCity,
      Location,
      StoreConfigProductTimings,
      User,
      Role,
      UserStore,
      ProductCategory,
      // Store state entities
      StoreStatusOverride,
      StoreShiprocketPickup,
      StoreOperationalState,
      StoreOutboxEvent,
      StoreWebhookOutbox,
      Review,
      Organization,
      Product,
      Order,
      Invoice,
      AuditLog
    ]),
    // Register worker entities with worker connection
    TypeOrmModule.forFeature(
      [StoreOperationalState, StoreWebhookOutbox],
      'worker', // Use worker connection for these entities
    ),

    MongooseModule.forFeature([
      { name: OndcTransactionLog.name, schema: OndcTransactionLogSchema },
      { name: City.name, schema: CitySchema },
    ]),
    UsersModule,
    OndcModule,
    CatalogTaxPolicyModule,
  ],
  controllers: [StoresController, StoreStateController],
  providers: [
    StoresService,
    MailService,
    UploadService,
    // Store state services
    StoreStateService,
    StoreEventsPublisher,
    StoreOutboxService,
    StoreStateSchedulerWorker,
    StoreWebhookOutboxWorker,
  ],
  exports: [StoresService, StoreStateService],
})

export class StoresModule { }
