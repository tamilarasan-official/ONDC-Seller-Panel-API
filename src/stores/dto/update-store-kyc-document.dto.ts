import { IsOptional, IsString } from 'class-validator';

export class UpdateStoreKYCDocumentDto {
  @IsOptional()
  @IsString()
  pan_card?: string;

  @IsOptional()
  @IsString()
  aadhar_card?: string;

  @IsOptional()
  @IsString()
  cancelled_cheque?: string;

  @IsOptional()
  @IsString()
  address_proof?: string;

  @IsOptional()
  @IsString()
  owner_pan_card?: string;

  @IsOptional()
  @IsString()
  store_front_image?: string;
}
