import { DataSource } from 'typeorm';
import { join } from 'path';
import * as dotenv from 'dotenv';

dotenv.config({
  path: `.env`,
});

export const AppDataSource = new DataSource({
  type: 'postgres',
  // host: process.env.POSTGRES_HOST,
  host: '127.0.0.1',
  port: Number(process.env.POSTGRES_PORT) ?? 5432,
  // username: process.env.POSTGRES_USER,
  username: 'postgres',
  password: 'postgres',
  database: 'ondc_seller',
  // password: process.env.POSTGRES_PASSWORD,
  // database: process.env.POSTGRES_DB,
  entities: [join(__dirname, 'src/**/*.entity{.ts,.js}')],
  migrations: [join(__dirname, 'src/migrations/*.ts')],
  synchronize: false,
  logging: true,
});
