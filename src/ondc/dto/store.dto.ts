import { IsArray, IsNumber, IsOptional, IsString } from "class-validator";

export class StoreSearchDto {

    @IsString()
    domain: string;

    @IsString()
    partner_code: string;

    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    city?: string[];

    @IsOptional()
    @IsArray()
    @IsNumber({}, { each: true })
    id?: number[];

    @IsOptional()
    @IsString()
    pincode?: string;

}