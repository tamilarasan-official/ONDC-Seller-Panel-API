import { IsNumber } from 'class-validator';

export class BulkProductUploadDto {
  @IsNumber()
  store_id: number;

  @IsNumber()
  category_id: number;
}

export interface ProductRow {
  // Basic Information
  name: string;
  short_description?: string;
  long_description?: string;
  barcode?: string;
  brand?: string;
  sequence: number;
  status?: boolean;
  category?: string; // Product category name
  
  // Pricing Information
  original_price: number;
  price: number;
  discount_type?: string;
  discount_value?: number;
  gst_percentage?: number;
  gst_price?: number;
  
  // Stock Information
  stock_quantity: number;
  max_sale_quantity?: number;
  
  // Physical Attributes
  length?: number;
  breadth?: number;
  height?: number;
  dimension_uom?: string;
  weight?: number;
  weight_uom?: string;
  
  // Product Settings
  is_cancellable?: boolean;
  is_returnable?: boolean;
  return_window?: number;
  shipment_buffer_window?: number;
  
  // Units
  uom?: string;
  uom_value?: string;
  
  // Variants and Customization
  have_variant?: boolean;
  have_customization?: boolean;
  
  // Images
  thumbnail_image?: string;
  
  // Tags (comma-separated)
  tags?: string;
  
  // Custom Fields (will be populated dynamically)
  [key: string]: any;
}

export interface BulkProductError {
  row: number;
  errors: { [key: string]: string };
  rowData: any;
} 