import { IsNotEmpty, IsNumber, IsArray, ArrayMinSize, ValidateNested, IsBoolean, IsOptional, IsString } from 'class-validator';
import { Transform, Type } from 'class-transformer';

class ReturnItemDto {
    @IsNotEmpty()
    id: number | string;
  
    @IsNumber()
    @Type(() => Number)
    @IsNotEmpty()
    quantity: number;
  
    @IsString()
    @IsNotEmpty()
    return_reason: string;
  
    @IsString()
    @IsNotEmpty()
    ttl_approval: string;
  
    @IsString()
    @IsNotEmpty()
    ttl_reverseqc: string;
  
    @IsString()
    @IsNotEmpty()
    return_image: string;
  }

export class OrderReturnDto {
    @IsNotEmpty()
    @IsString()
    @Type(() => String)
    order_id: string;
  
    @IsNotEmpty()
    store_id: number | string;
  
    @IsArray()
    @ArrayMinSize(1, { message: 'Items array cannot be empty' })
    @ValidateNested({ each: true })
    @Type(() => ReturnItemDto)
    items: ReturnItemDto[];
  
    @Transform(({ value }) => value === 'true' || value === true)
    @IsBoolean()
    @IsOptional()
    is_from_buyer?: boolean;
  
    @IsString()
    @IsNotEmpty()
    external_reference_value: string;
  }