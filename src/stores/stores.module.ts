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
@Module({
  imports: [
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
      StoreConfigZone,
      StoreConfigZoneCity,
      Location,
      StoreConfigProductTimings,
      User,
      Role,
      UserStore,
      ProductCategory,
    ]),
    UsersModule,
  ],
  controllers: [StoresController],
  providers: [StoresService, MailService, UploadService],
  exports: [StoresService],
})
export class StoresModule {}
