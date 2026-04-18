import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { join } from 'path';

/**
 * Separate database connection pool for background workers
 * This prevents workers from exhausting connections needed for API requests
 */
@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      name: 'worker', // Named connection for workers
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
          entities: [join(__dirname, '../../**/*.entity{.ts,.js}')],
          synchronize: false,
          logging: ['error', 'warn'],
          maxQueryExecutionTime: configService.get<number>('DB_SLOW_QUERY_MS', 5000),
          ssl: sslOption,
          keepConnectionAlive: true,
          extra: {
            // Separate pool for workers - smaller pool since they run in background
            max: configService.get<number>('DB_WORKER_POOL_MAX') ?? 20,
            min: configService.get<number>('DB_WORKER_POOL_MIN') ?? 2,
            idleTimeoutMillis:
              configService.get<number>('DB_WORKER_IDLE_TIMEOUT_MS') ?? 30000,
            connectionTimeoutMillis:
              configService.get<number>('DB_WORKER_CONNECTION_TIMEOUT_MS') ?? 5000,
            ssl: sslOption,
          },
        };
      },
    }),
  ],
  exports: [TypeOrmModule],
})
export class WorkerDatabaseModule {}

