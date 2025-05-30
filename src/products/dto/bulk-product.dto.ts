import { IsNumber } from 'class-validator';

export class BulkProductUploadDto {
  @IsNumber()
  store_id: number;

  @IsNumber()
  category_id: number;
}

export interface BulkProductError {
  row: number;
  errors: { [key: string]: string };
  rowData: any;
} 