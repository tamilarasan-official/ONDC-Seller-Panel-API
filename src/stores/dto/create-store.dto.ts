import { Type } from 'class-transformer';
import { IsBoolean, IsNotEmpty, IsOptional, IsString, ValidateNested } from 'class-validator';
import { Category } from 'src/category/entities/category.entity';
import { StoreAddress } from '../entities/store-address.entity';
import { StoreBankDetail } from '../entities/store-bank-detail.entity';
import { CreateStoreAddressDto } from './create-store-address.dto';
import { CreateStoreBankDetailDto } from './create-store-bank-details.dto';
import { UpdateStoreAddressDto } from './update-store-address.dto';
import { UpdateStoreBankDetailDto } from './update-store-bank-detail.dto';

export class CreateStoreDto {
  @IsNotEmpty()
  @IsString()
  name: string;

  @IsNotEmpty()
  @IsString()
  display_name: string;

  @IsNotEmpty()
  @IsString()
  organization_code: string;

  @IsOptional()
  @IsString()
  logo?: string;

  @IsNotEmpty()
  @IsString()
  gst_no: string;

  @IsNotEmpty()
  @IsString()
  fssai_no: string;

  @IsBoolean()
  @IsOptional()
  is_kyc_verified?: boolean;

  @IsBoolean()
  @IsOptional()
  participate_ondc?: boolean;

  @IsBoolean()
  @IsOptional()
  status?: boolean;

  @IsNotEmpty()
  @Type(() => Category)
  category: Category;

  @IsOptional()
  @ValidateNested()
  @Type(() => CreateStoreAddressDto)
  address?: CreateStoreAddressDto | UpdateStoreAddressDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => CreateStoreBankDetailDto)
  bankDetail?: CreateStoreBankDetailDto | UpdateStoreBankDetailDto;
}
