import { Type } from "class-transformer";
import { IsNotEmpty, IsNumber, IsOptional, IsString } from "class-validator";

export class CreateSettlementDto {
    @IsNotEmpty()
    @IsNumber()
    @Type(() => Number)
    store_id: number;

    @IsNotEmpty()
    @IsNumber()
    @Type(() => Number)
    order_id: number;

    @IsOptional()
    @IsString()
    transaction_log_id: string;

    @IsOptional()
    @IsString()
    collector_app_id: string;

    @IsOptional()
    @IsString()
    receiver_app_id: string;

    @IsOptional()
    @IsString()
    state: string;
    
    @IsOptional()
    @IsString()
    order_recon_status: string;

    @IsOptional()
    @IsString()
    recon_status: string;
    
    @IsOptional()
    @IsString()
    counter_party: string;

    @IsOptional()
    @IsNumber()
    @Type(() => Number)
    amount: number;
    
    @IsOptional()
    @IsString()
    type: string;

    @IsOptional()
    @IsString()
    status: string; 

}
