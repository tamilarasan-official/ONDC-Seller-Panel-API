import { forwardRef, Module } from '@nestjs/common';
import { OndcController } from './ondc.controller';
import { OndcService } from './ondc.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MongooseModule } from '@nestjs/mongoose';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { Store } from 'src/stores/entities/store.entity';
import { Product } from 'src/products/entities/product.entity';
import { Order } from 'src/orders/entities/order.entity';
import { Invoice } from 'src/invoices/entities/invoice.entity';
import { InvoiceItem } from 'src/invoices/entities/invoice-item.entity';
import { AuditLog } from 'src/audit-logs/entities/audit-log.entity';
import { OrderCancelReason } from 'src/order-cancel-reasons/entities/order-cancel-reason.entity';
import { OndcTransactionLog, OndcTransactionLogSchema } from './schemas/ondc-transaction-log.schema';
import { City, CitySchema } from './schemas/city.schema';
import { ShiprocketModule } from 'src/shiprocket/shiprocket.module';
import { InvoicesModule } from 'src/invoices/invoices.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Store,
      Product,
      Order,
      Invoice,
      InvoiceItem,
      AuditLog,
      OrderCancelReason,
      
    ]),
    MongooseModule.forRootAsync({
      imports: [ConfigModule,],
      useFactory: async (configService: ConfigService) => {
        const uri = configService.get<string>('MONGODB_URL');
        const dbName = configService.get<string>('MONGODB_DB_NAME');
        
        if (!uri) {
          throw new Error('MONGODB_URL environment variable is not defined');
        }
        
        return {
          uri,
          dbName: dbName,
        };
      },
      inject: [ConfigService],
    }),
    MongooseModule.forFeature([
      { name: OndcTransactionLog.name, schema: OndcTransactionLogSchema },
      { name: City.name, schema: CitySchema }
    ]),
    forwardRef(() => ShiprocketModule),
    forwardRef(() => InvoicesModule),
  ],
  controllers: [OndcController],
  providers: [OndcService],
  exports: [OndcService],
})
export class OndcModule {}
