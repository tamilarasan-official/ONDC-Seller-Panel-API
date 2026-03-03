import { forwardRef, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ShiprocketController } from './shiprocket.controller';
import { ShiprocketWebhookController } from './shiprocket-webhook.controller';
import { ShiprocketService } from './shiprocket.service';
import { ShiprocketAuthService } from './shiprocket-auth.service';
import { ShiprocketApiService } from './shiprocket-api.service';
import { Invoice } from 'src/invoices/entities/invoice.entity';
import { InvoicesModule } from 'src/invoices/invoices.module';
import { Store } from 'src/stores/entities/store.entity';
import { StoreShiprocketPickup } from 'src/stores/entities/store-shiprocket-pickup.entity';

@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forFeature([Invoice, Store, StoreShiprocketPickup]),
    forwardRef(() => InvoicesModule),
  ],
  controllers: [ShiprocketController, ShiprocketWebhookController],
  providers: [ShiprocketAuthService, ShiprocketApiService, ShiprocketService],
  exports: [ShiprocketService],
})
export class ShiprocketModule {}
