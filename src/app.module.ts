import { Module } from '@nestjs/common';
import { ServeStaticModule } from '@nestjs/serve-static';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { join } from 'path';
import { CategoryModule } from './category/category.module';
import { ProductCategoriesModule } from './product-categories/product-categories.module';
import { StoresModule } from './stores/stores.module';
import { AttributesModule } from './attributes/attributes.module';
import { ProductsModule } from './products/products.module';
import { CustomizationCategoriesModule } from './customization-categories/customization-categories.module';
import { MailerModule } from '@nestjs-modules/mailer';
import { FieldAttributeModule } from './field-attribute/field-attribute.module';
import { LocationsModule } from './locations/locations.module';
import { OrderCancelReasonsModule } from './order-cancel-reasons/order-cancel-reasons.module';
import { OrderReturnReasonsModule } from './order-return-reasons/order-return-reasons.module';
import { AuditLogsModule } from './audit-logs/audit-logs.module';
import { CustomersModule } from './customers/customers.module';
import { OrdersModule } from './orders/orders.module';
import { OrganizationModule } from './organization/organization.module';
import { HandlebarsAdapter } from '@nestjs-modules/mailer/dist/adapters/handlebars.adapter';
import * as Handlebars from 'handlebars';
import { InvoicesModule } from './invoices/invoices.module';
import { RolesModule } from './roles/roles.module';
import { UsersModule } from './users/users.module';
import { AuthModule } from './auth/auth.module';
import { OndcModule } from './ondc/ondc.module';
import { SettlementsModule } from './settlements/settlements.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { MapsModule } from './maps/maps.module';
import { FiltersModule } from './filters/filters.module';
import { OtpModule } from './otp/otp.module';
import { NotificationsModule } from './notifications/notifications.module';
import { ReviewsModule } from './reviews/reviews.module';
import { ScheduleModule } from '@nestjs/schedule';
import 'dotenv/config';
import { HealthModule } from './health/health.module';
import { ExotelModule } from './exotel/exotel.module';
import { ShiprocketModule } from './shiprocket/shiprocket.module';
import { ReportModule } from './report/report.module';
import { TaxReportsModule } from './tax-reports/tax-reports.module';
import { OutboundSyncModule } from './outbound-sync/outbound-sync.module';
import { NotificationDeliveryModule } from './notification-delivery/notification-delivery.module';
import envFileConfig from './config/env-file.config';

@Module({
  imports: [
    ConfigModule.forRoot({
      envFilePath: `.env`,
      isGlobal: true,
      load: [envFileConfig],
    }),
    ScheduleModule.forRoot(),

    ServeStaticModule.forRoot({
      rootPath: join(__dirname, '..', 'uploads'),
      serveRoot: '/uploads',
    }),
    MailerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        // Register Handlebars helpers
        Handlebars.registerHelper('eq', (a: any, b: any) => a === b);

        return {
          transport: {
            host: configService.get<string>('MAILER_HOST'),
            port: configService.get<number>('MAILER_PORT'),
            secure: false,
            auth: {
              user: configService.get<string>('MAILER_USER'),
              pass: configService.get<string>('MAILER_PASS'),
            },
          },
          defaults: {
            from: `"No Reply" <${configService.get<string>('MAILER_FROM')}>`,
          },
          template: {
            dir: join(__dirname, 'templates'),
            adapter: new HandlebarsAdapter(),
            options: {
              strict: true,
            },
          },
        };
      },
    }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        // SSL is enabled by default (production behavior unchanged).
        // To disable for local Postgres, set POSTGRES_SSL=false in .env.
        const sslDisabled =
          (configService.get<string>('POSTGRES_SSL') || '').toLowerCase() ===
          'false';
        const sslOption = sslDisabled ? false : { rejectUnauthorized: false };

        return {
          type: 'postgres',
          host: configService.get<string>('POSTGRES_HOST'),
          port: configService.get<number>('POSTGRES_PORT'),
          username: configService.get<string>('POSTGRES_USER'),
          password: configService.get<string>('POSTGRES_PASSWORD'),
          database: configService.get<string>('POSTGRES_DB'),
          entities: [join(__dirname, '**/*.entity{.ts,.js}')],
          synchronize: false,
          logging: ['error', 'warn'], // 'query'
          maxQueryExecutionTime: configService.get<number>('DB_SLOW_QUERY_MS', 5000),
          ssl: sslOption,
          keepConnectionAlive: true,
          extra: {
            // API connection pool - separate from worker pool
            // Increased default since workers now use separate pool
            max: configService.get<number>('DB_POOL_MAX') ?? 30,
            min: configService.get<number>('DB_POOL_MIN') ?? 5,
            idleTimeoutMillis:
              configService.get<number>('DB_IDLE_TIMEOUT_MS') ?? 30000,
            connectionTimeoutMillis:
              configService.get<number>('DB_CONNECTION_TIMEOUT_MS') ?? 5000,
            ssl: sslOption,
          },
        };
      },
    }),
    CategoryModule,
    ProductCategoriesModule,
    StoresModule,
    AttributesModule,
    ProductsModule,
    CustomizationCategoriesModule,
    FieldAttributeModule,
    LocationsModule,
    OrderCancelReasonsModule,
    OrderReturnReasonsModule,
    AuditLogsModule,
    CustomersModule,
    OrdersModule,
    OrganizationModule,
    InvoicesModule,
    RolesModule,
    UsersModule,
    AuthModule,
    OndcModule,
    SettlementsModule,
    DashboardModule,
    MapsModule,
    FiltersModule,
    OtpModule,
    NotificationsModule,
    ReviewsModule,
    OutboundSyncModule.forRoot(),
    NotificationDeliveryModule.forRoot(),
    HealthModule,
    ExotelModule,
    ShiprocketModule,
    ReportModule,
    TaxReportsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule { }
