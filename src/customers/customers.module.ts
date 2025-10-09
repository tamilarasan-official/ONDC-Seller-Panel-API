import { Module } from '@nestjs/common';
import { CustomersService } from './customers.service';
import { CustomersController } from './customers.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CustomerBillingAddress } from './entities/customer-billing-address.entity';
import { CustomerShippingAddress } from './entities/customer-shipping-address.entity';
import { Customer } from './entities/customer.entity';
import { Store } from 'src/stores/entities/store.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Customer,
      CustomerBillingAddress,
      CustomerShippingAddress,
      Store,
    ]),
  ],
  controllers: [CustomersController],
  providers: [CustomersService],
  exports: [CustomersService],
})
export class CustomersModule {}
