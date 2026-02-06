import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('app_version_config')
@Index(['platform', 'is_active'])
export class AppVersionConfig {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 20 })
  platform: string; // 'android' or 'ios'

  @Column({ type: 'varchar', length: 50 })
  minimum_version: string; // e.g., "1.2.3"

  @Column({ type: 'int' })
  minimum_version_code: number; // e.g., 45

  @Column({ type: 'boolean', default: false })
  force_update: boolean;

  @Column({ type: 'text', nullable: true })
  update_message: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  update_url: string;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @CreateDateColumn({ type: 'timestamp' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  updated_at: Date;
}


