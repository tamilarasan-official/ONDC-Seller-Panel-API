import { Type } from "class-transformer";
import { IsNotEmpty, IsNumber } from "class-validator";

export class OrderCancelDto {

    @IsNotEmpty()
    @IsNumber()
    @Type(() => Number)
    cancel_reason_id: number;

}