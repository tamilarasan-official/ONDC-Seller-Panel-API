import { Type } from "class-transformer";
import { IsNotEmpty, IsNumber, IsString } from "class-validator";

export class CreateInvoiceDto {

    @IsNumber()
    @IsNotEmpty()
    @Type(() => Number)
    order_id: number;

    @IsString()
    @IsNotEmpty()
    type: 'cancelled' | 'returned' | 'billed';

    @IsNumber()
    @IsNotEmpty()
    @Type(() => Number)
    reason_id: number;


}
