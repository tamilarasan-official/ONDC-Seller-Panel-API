import { Type } from "class-transformer";
import { ArrayNotEmpty, IsArray, IsBoolean, IsDecimal, IsNotEmpty, IsNumber, IsOptional, IsString, ValidateNested } from "class-validator";
import { UpdateStoreConfigPincodeDto } from "./update-store-config-pincode.dto";

export class UpdateStoreConfigDto {
    @IsBoolean()
    @IsOptional()
    is_ondc_enabled?: boolean;
  
    @IsBoolean()
    @IsOptional()
    is_auto_invoice?: boolean;
  
    @IsBoolean()
    @IsOptional()
    is_gst_inclusive?: boolean;
  
    @IsBoolean()
    @IsOptional()
    is_stock_check?: boolean;
  
    @IsBoolean()
    @IsOptional()
    is_pickup_available?: boolean;
  
    @IsNumber()
    @IsOptional()
    minimum_purchase_amount?: number;
  
    @IsNumber()
    @IsOptional()
    delivery_type: number;
  
    @IsString()
    @IsOptional()
    delivery_tat?: string;
  
    @IsArray()
    @IsOptional()
    @ArrayNotEmpty({ message: "Pincodes array cannot be empty if provided" })
    @IsString({ each: true })
    pincodes?: string[]; 
  }