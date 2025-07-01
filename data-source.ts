import { DataSource } from 'typeorm';
import { join } from 'path';

export const AppDataSource = new DataSource({
  type: 'postgres',
  // host: '172.235.14.102',
  host: 'localhost',
  port: 5432,
  username: 'postgres',
  // password: 'Valar@12345',
  password: 'postgres',
  // database: 'ondc_seller',
  database: 'admin_api',
  entities: [join(__dirname, 'src/**/*.entity{.ts,.js}')],
  migrations: [join(__dirname, 'src/migrations/*.ts')],
  synchronize: false,
  logging: true,
});
