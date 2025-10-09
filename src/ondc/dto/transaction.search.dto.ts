import { IsBoolean, IsDateString, IsNumber, IsOptional, IsString, Matches } from "class-validator";
import { Transform } from "class-transformer";

export class TransactionSearchDto {
    @IsOptional()
    @IsString()
    transaction_id: string;

    @IsOptional()
    @IsString()
    action: string;
    
    @IsOptional()
    @IsString()
    city: string;

    @Transform(({ value }) => parseInt(value))
    @IsNumber({maxDecimalPlaces: 0,allowNaN: false,allowInfinity: false}, {message: 'Page required'})
    page: number;
    
    @Transform(({ value }) => parseInt(value))
    @IsNumber({maxDecimalPlaces: 0,allowNaN: false,allowInfinity: false}, {message: 'Page size required'})
    page_size: number;

    @IsDateString({}, {message: 'Start date required'})
    start_date: string;
    
    @IsDateString({}, {message: 'End date required'})
    end_date: string;
}