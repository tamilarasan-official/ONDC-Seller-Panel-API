import { Type } from 'class-transformer';
import { IsNumber } from 'class-validator';

export const EXCEL_COLUMN_MAPPINGS = {
  Name: 'name',
  'Short Description': 'short_description',
  'Long Description': 'long_description',
  Barcode: 'barcode',
  Brand: 'brand',
  Sequence: 'sequence',
  Status: 'status',
  Category: 'category',

  MRP: 'original_price',
  'Sale Price': 'price',
  'Discount Type': 'discount_type',
  'Discount Value': 'discount_value',
  'GST Percentage': 'gst_percentage',
  'GST Price': 'gst_price',

  Stock: 'stock_quantity',
  'Maximum Sale Quantity': 'max_sale_quantity',

  Length: 'length',
  Breadth: 'breadth',
  Height: 'height',
  Unit: 'dimension_uom',
  Weight: 'weight',
  'Weight Unit': 'weight_uom',

  'Is Cancellable': 'is_cancellable',
  'Is Returnable': 'is_returnable',
  'Return Window': 'return_window',
  'Shipment Buffer Window': 'shipment_buffer_window',

  UOM: 'uom',
  'UOM Value': 'uom_value',
  ProductCode: 'reference_code',
} as const;

export type ExcelColumnKeys = keyof typeof EXCEL_COLUMN_MAPPINGS;
export type DTOKeys = (typeof EXCEL_COLUMN_MAPPINGS)[ExcelColumnKeys];

export class BulkProductUploadDto {
  @IsNumber()
  @Type(() => Number)
  store_id: number;

  @IsNumber()
  @Type(() => Number)
  category_id: number;
}

export interface ProductRow {
  name: string;
  short_description?: string;
  long_description?: string;
  barcode?: string;
  brand?: string;
  sequence: number;
  status?: boolean;
  category?: string;

  original_price: number;
  price: number;
  discount_type?: string;
  discount_value?: number;
  gst_percentage?: number;
  gst_price?: number;

  stock_quantity: number;
  max_sale_quantity?: number;

  length?: number;
  breadth?: number;
  height?: number;
  dimension_uom?: string;
  weight?: number;
  weight_uom?: string;

  is_cancellable?: boolean;
  is_returnable?: boolean;
  return_window?: number;
  shipment_buffer_window?: number;

  uom?: string;
  uom_value?: string;

  [key: string]: any;
}

export interface BulkProductError {
  row: number;
  errors: { [key: string]: string };
  rowData: any;
}

export interface MenuRow {
  'Product Category': string;
  'Product Sub Category'?: string;
}

export interface CatalogRow {
  Name?: string;
  ProductName?: string;
  ProductCategory?: string;
  ProductSubCategory?: string;
  Sequence: number;
  Description?: string;
  MRP?: number;
  ProductCode?: string;
  GSTPercentage?: number;
  FoodType?: string;
  Status?: string;
  Availability?: string;
  NumberOfPeople?: string;
  WeightPerServing?: number;
  WeightUnit?: string;
  SpiceLevel?: string;
  Frosting?: string;
  PredefinedTags?: string;
}


