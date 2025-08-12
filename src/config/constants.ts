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
}

export interface FoodType {
  id: string;
  value: string;
}

export const FOOD_TYPES: FoodType[] = [
  { id: 'veg', value: 'Veg' },
  { id: 'non-veg', value: 'Non Veg' },
  { id: 'egg', value: 'Egg' },
];
