interface PaymentOption {
  id: number;
  name: string;
}

interface PaymentMethod {
  id: number;
  name: string;
  PAYMENT_OPTIONS?: PaymentOption[];
}

interface DeliveryType {
  id: number;
  name: string;
  key: string;
}

interface Day {
  id: number;
  name: string;
  key: string;
}

interface DeliveryChargeType {
  id: number;
  name: string;
  key: string;
}

interface DeliveryChargeAcquiredBy {
  id: number;
  name: string;
  key: string;
}

interface ChargeMode {
  id: string;
  name: string;
  key: string;
}

export const PAYMENT_METHODS: PaymentMethod[] = [
  { id: 1, name: 'cash' },
  {
    id: 2,
    name: 'online',
    PAYMENT_OPTIONS: [
      { id: 1, name: 'credit_card' },
      { id: 2, name: 'debit_card' },
      { id: 3, name: 'upi' },
      { id: 4, name: 'wallet' },
    ],
  },
];

export const DELIVERY_TYPES: DeliveryType[] = [
  { id: 1, name: 'Hyper Local', key: 'hyperlocal' },
  { id: 2, name: 'Inter City', key: 'inter-city' },
  { id: 3, name: 'Pan India', key: 'pan-india' },
];

export const DELIVERY_CHARGE_TYPE: DeliveryChargeType[] = [
  { id: 1, name: 'Store Delivery', key: 'store_delivery' },
  { id: 2, name: 'Partner Delivery', key: 'partner_delivery' },
  { id: 3, name: 'Ondc Delivery', key: 'ondc_delivery' },
];

export const DELIVERY_CHARGE_ACQUIRED_BY: DeliveryChargeAcquiredBy[] = [
  { id: 1, name: 'Buyer', key: 'buyer' },
  { id: 2, name: 'Seller', key: 'seller' },
];

export const CHARGE_MODES: ChargeMode[] = [
  { id: 'FREE', name: 'Free', key: 'free' },
  { id: 'FIXED', name: 'Fixed', key: 'fixed' },
  { id: 'API', name: 'API', key: 'api' },
];

export const DAYS: Day[] = [
  { id: 1, name: 'Monday', key: 'monday' },
  { id: 2, name: 'Tuesday', key: 'tuesday' },
  { id: 3, name: 'Wednesday', key: 'wednesday' },
  { id: 4, name: 'Thursday', key: 'thursday' },
  { id: 5, name: 'Friday', key: 'friday' },
  { id: 6, name: 'Saturday', key: 'saturday' },
  { id: 7, name: 'Sunday', key: 'sunday' },
];

interface FieldTypes {
  id: number;
  name: string;
}

export const FIELDTYPES: FieldTypes[] = [
  { id: 1, name: 'Text' },
  { id: 2, name: 'Textarea' },
  { id: 3, name: 'Select' },
  { id: 4, name: 'Radio' },
  { id: 5, name: 'Checkbox' },
  { id: 6, name: 'File' },
  { id: 7, name: 'Date' },
];

interface DeliveryChargeTypes {
  id: number;
  name: string;
  key: string;
}

export const DELIVERY_CHARGE_TYPES: DeliveryChargeTypes[] = [
  { id: 1, name: 'Free Delivery', key: 'free_delivery' },
  { id: 2, name: 'Flat Rate', key: 'flat_rate' },
  { id: 3, name: 'Rate by Zone', key: 'rate_by_zone' },
  { id: 4, name: 'Rate by Distance', key: 'rate_by_distance' },
  { id: 5, name: 'Rate by Order Value', key: 'rate_by_order_value' },
];

export enum UserRole {
  SuperAdmin = 1,
  SuperUser = 2,
  StoreAdmin = 3,
  StoreUser = 4,
  SupportAdmin = 5,
  FleetAdmin = 6,
}

/** Roles that see overall order count per customer (all stores in org). */
export const CUSTOMER_OVERALL_ORDER_COUNT_ROLE_IDS: number[] = [
  UserRole.SuperAdmin,
  UserRole.SuperUser,
  UserRole.SupportAdmin,
  UserRole.FleetAdmin,
];

export const STORE_STATUS = [
  { id: 'pending', name: 'Pending' },
  { id: 'active', name: 'Active' },
  { id: 'inactive', name: 'InActive' },
];

export const ORDER_STATUS = [
  { id: 'pending', name: 'Pending' },
  { id: 'completed', name: 'Completed' },
  { id: 'part-completed', name: 'Part Completed' },
  { id: 'cancelled', name: 'Cancelled' },
  { id: 'part-billed', name: 'Part Billed' },
  { id: 'billed', name: 'Billed' },
  { id: 'part-shipped', name: 'Part Shipped' },
  { id: 'shipped', name: 'Shipped' },
];

export const INVOICE_STATUS = [
  { id: 'delivered', name: 'Delivered' },
  { id: 'cancelled', name: 'Cancelled' },
  { id: 'billed', name: 'Billed' },
  { id: 'out-for-delivery', name: 'Out For Delivery' },
  { id: 'packed', name: 'Packed' },
  { id: 'agent-assigned', name: 'Agent Assigned' },
  { id: 'picked', name: 'Picked' },
];

export const RETURN_STATUS = [
  { id: 'created', name: 'Created' },
  { id: 'approved', name: 'Approved' },
  { id: 'rejected', name: 'Rejected' },
  { id: 'liquidated', name: 'Liquidated' },
  { id: 'return-pick-failed', name: 'Return Pick Failed' },
  { id: 'return-delivered', name: 'Return Delivered' },
  { id: 'return-picked', name: 'Return Picked' },
];

export const PRODUCT_STATUS = [
  { id: true, name: 'True' },
  { id: false, name: 'False' },
];

export interface FoodType {
  id: string;
  value: string;
}

export const FOOD_TYPES: FoodType[] = [
  { id: 'veg', value: 'Veg' },
  { id: 'non-veg', value: 'Non Veg' },
  { id: 'egg', value: 'Egg' },
  { id: 'veg-and-non-veg', value: 'Veg and Non-Veg' },
  { id: 'pure-veg', value: 'Pure Veg' },
];

/** Role names allowed to register user-level FCM token and receive global order notifications (opt-in). */
export const NOTIFICATION_ORDER_ELIGIBLE_ROLE_NAMES: string[] = [
  'Super Admin',
  'Super User',
  'Support Admin',
  'Fleet Admin',
  'Store Admin',
  'Store User',
];

/** Role names that receive order notifications for all orgs (no UserStore filter). Others are limited to orgs they have store access to. */
export const NOTIFICATION_SUPER_ROLE_NAMES: string[] = [
  'Super Admin',
  'Super User',
];
