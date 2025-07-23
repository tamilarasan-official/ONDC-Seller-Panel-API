import { IsNotEmpty, IsNumber, IsOptional, IsString } from "class-validator";

export class CreateStoreBankDetailDto {
    @IsNotEmpty()
    @IsNumber()
    account_number: number;
  
    @IsNotEmpty()
    @IsString()
    account_holder_name: string;
  
    @IsNotEmpty()
    @IsString()
    bank_name: string;
  
    @IsOptional()
    @IsString()
    branch_name?: string;
  
    @IsNotEmpty()
    @IsString()
    address: string;
  
    @IsNotEmpty()
    @IsString()
    ifsc_code: string;
  
    @IsNotEmpty()
    @IsString()
    pan_number: string;
  
    @IsOptional()
    @IsString()
    upi_id?: string;
}