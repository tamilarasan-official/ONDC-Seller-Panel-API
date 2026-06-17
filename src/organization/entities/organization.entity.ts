import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity()
export class Organization {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 255, nullable: false })
  organization_name: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  organization_code: string;

  @Column({ type: 'text', nullable: false })
  logo: string;

  @Column({ type: 'text', nullable: true })
  favicon_url: string | null;

  @Column({ type: 'jsonb', nullable: false })
  subscriber_details: object;

  @Column({ type: 'text', nullable: false })
  short_description: string;

  @Column({ type: 'text', nullable: false })
  long_description: string;

  @Column({ type: 'text', nullable: false })
  address: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  email: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  contact_number: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  whatsapp_support_number: string | null;

  @Column({ type: 'varchar', length: 255, nullable: false })
  website: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  gst_number: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  timezone: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  currency: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  date_format: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  company_code: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  bank_code: string | null;

  @Column({ type: 'varchar', length: 255, nullable: false })
  account_number: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  bank_name: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  ifsc_code: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  branch_name: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  account_holder_name: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  pan_number: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  name_as_per_pan: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  date_of_incorporation: string;

  @Column({ type: 'boolean', default: true })
  status: boolean;

  @CreateDateColumn({ type: 'timestamp' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  updated_at: Date;
}
