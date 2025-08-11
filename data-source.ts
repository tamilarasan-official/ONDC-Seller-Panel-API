import { DataSource } from 'typeorm';
import { join } from 'path';
import * as dotenv from 'dotenv';

dotenv.config({
  path: `.env`,
});

export const AppDataSource = new DataSource({
  type: 'postgres',
  // host: process.env.POSTGRES_HOST,
  host: 'localhost',
  port: Number(process.env.POSTGRES_PORT) ?? 5432,
  username: process.env.POSTGRES_USER,
  // password: process.env.POSTGRES_PASSWORD,
  password: 'postgres',
  database: process.env.POSTGRES_DB,
  entities: [join(__dirname, 'src/**/*.entity{.ts,.js}')],
  migrations: [join(__dirname, 'src/migrations/*.ts')],
  synchronize: false,
  logging: true,
});
