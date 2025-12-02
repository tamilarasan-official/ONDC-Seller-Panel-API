import { Category } from 'src/category/entities/category.entity';
import {
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  OneToOne,
  UpdateDateColumn,
} from 'typeorm';
import { Column, PrimaryGeneratedColumn } from 'typeorm';
import { StoreAddress } from './store-address.entity';
import { StoreBankDetail } from './store-bank-detail.entity';
import { StoreKYCDocument } from './store-kyc-document.entity';
import { StoreAvailableDay } from './store-available-day.entity';
import { StoreTiming } from './store-timing.entity';
import { StoreHoliday } from './store-holiday.entity';
import { StorePaymentMethod } from './store-payment-method.entity';
import { StoreOnlinePaymentMethod } from './store-online-payment-methods.entity';
import { StoreConfig } from './store-config.entity';
import { Product } from 'src/products/entities/product.entity';
import { StoreDeliveryChargeType } from './store-delivery-charge-type.entity';
import { Order } from 'src/orders/entities/order.entity';
import { Attribute } from 'src/attributes/entities/attribute.entity';
import { ProductCategory } from 'src/product-categories/entities/product-category.entity';
import { User } from 'src/users/entities/user.entity';
import { StoreSettlement } from 'src/settlements/entities/store-settlement.entity';

@Entity()
export class Store {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 255, nullable: false })
  @Index()
  name: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  display_name: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  organization_code: string;

  @Column({ type: 'text', nullable: true })
  logo: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  gst_no: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  fssai_no?: string;

  @Column({ type: 'boolean', default: false })
  is_kyc_verified: boolean;

  @Column({ type: 'boolean', default: false })
  participate_ondc: boolean;

  @Column({ type: 'varchar', length: 255, nullable: true })
  udhayam_id?: string;

  @Column({
    type: 'enum',
    enum: ['pending', 'active', 'inactive'],
    default: 'pending',
  })
  status: string;

  @Column({ type: 'varchar', nullable: true, length: 255 })
  website?: string;

  @ManyToOne(() => Category, (category) => category.stores, {
    onDelete: 'CASCADE',
  })
  category: Category;

  @OneToOne(() => StoreAddress, (address) => address.store, {
    cascade: true,
  })
  @JoinColumn({ name: 'store_address_id' })
  address: StoreAddress;

  @ManyToOne(() => StoreBankDetail, (bankDetail) => bankDetail.stores, {
    cascade: true,
  })
  @JoinColumn({ name: 'store_bank_detail_id' })
  bankDetail: StoreBankDetail;

  @ManyToOne(() => StoreKYCDocument, (kycDocument) => kycDocument.stores, {
    cascade: true,
  })
  @JoinColumn({ name: 'store_kyc_document_id' })
  kycDocument: StoreKYCDocument;

  @OneToOne(() => StoreTiming, (timing) => timing.store, {
    cascade: true,
  })
  @JoinColumn({ name: 'store_timing_id' })
  timing: StoreTiming;

  @OneToMany(() => StoreAvailableDay, (availableDay) => availableDay.store, {
    cascade: true,
  })
  availableDays: StoreAvailableDay[];

  @OneToMany(() => StoreHoliday, (holiday) => holiday.store, {
    cascade: true,
  })
  holidays: StoreHoliday[];

  @OneToOne(() => StorePaymentMethod, (paymentMethod) => paymentMethod.store, {
    cascade: true,
  })
  @JoinColumn({ name: 'store_payment_method_id' })
  paymentMethod: StorePaymentMethod;

  @OneToMany(
    () => StoreOnlinePaymentMethod,
    (onlinePaymentMethod) => onlinePaymentMethod.store,
    {
      cascade: true,
    },
  )
  onlinePaymentMethods: StoreOnlinePaymentMethod[];

  @OneToOne(() => StoreConfig, (config) => config.store, {
    cascade: true,
  })
  @JoinColumn({ name: 'store_config_id' })
  config: StoreConfig;

  @OneToMany(() => Product, (product) => product.store, {
    cascade: true,
  })
  products: Product[];

  @OneToOne(
    () => StoreDeliveryChargeType,
    (deliveryChargeType) => deliveryChargeType.store,
    {
      cascade: true,
    },
  )
  @JoinColumn({ name: 'store_delivery_charge_type_id' })
  deliveryType: StoreDeliveryChargeType;

  @OneToMany(() => Order, (order) => order.store, {
    cascade: true,
  })
  orders: Order[];

  @Column({ type: 'varchar', nullable: true, length: 255 })
  store_type: string;

  @Column({ type: 'varchar', nullable: true, length: 255 })
  aadhar_no?: string;

  @Column({ type: 'varchar', length: 255, nullable: false, default: null })
  owner_name: string;

  @Column({ type: 'varchar', length: 20, nullable: false })
  owner_phone_number: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  owner_email: string;

  @Column({ type: 'varchar', nullable: true, length: 50 })
  food_type?: string;

  @Column({
    type: 'enum',
    enum: ['single', 'multi'],
    default: 'single',
  })
  location_type: string;

  @Column({ type: 'int', nullable: true })
  parent_store_id?: number;

  @ManyToOne(() => Store, (store) => store.child_stores, { nullable: true })
  @JoinColumn({ name: 'parent_store_id' })
  parent_store?: Store;

  @OneToMany(() => Store, (store) => store.parent_store)
  child_stores?: Store[];

  @Column({
    type: 'enum',
    enum: ['main', 'branch'],
    default: 'main',
  })
  store_role: string;

  @Column({ type: 'text', nullable: true, array: true })
  store_tags?: string[];

  @OneToMany(() => Attribute, (attribute) => attribute.store)
  attributes: Attribute[];
  @OneToMany(
    () => ProductCategory,
    (productCategory) => productCategory.store,
    {
      cascade: true,
      // Removed eager: true to prevent automatic loading in all queries
      // This was causing 5-6 second queries due to nested eager relations
      // Use explicit relations: ['productCategories'] where needed
    },
  )
  productCategories?: ProductCategory[];

  @OneToMany(() => StoreSettlement, (settlement) => settlement.store)
  settlements: StoreSettlement[];

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by' })
  created_by: number | User;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'updated_by' })
  updated_by?: number | User;

  @CreateDateColumn({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  updated_at: Date;
}
