import { Type } from 'class-transformer';
import { IsBoolean, IsNumber, Max, Min } from 'class-validator';

export class UpdateCatalogTaxPolicyDto {
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  min_product_tax: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  min_seller_commission: number;

  @Type(() => Boolean)
  @IsBoolean()
  fixed_product_tax: boolean;

  @Type(() => Boolean)
  @IsBoolean()
  fixed_seller_commission: boolean;
}
