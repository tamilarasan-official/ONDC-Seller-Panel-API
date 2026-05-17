import { IsArray, IsIn, IsNotEmpty, IsOptional, IsString } from "class-validator";


export class SyncStoresDto {
    @IsString()
    @IsNotEmpty()
    storeId: string;

    @IsString()
    @IsNotEmpty()
    @IsIn(['active', 'inactive'], { message: 'Status must be either active or inactive' })
    status: string;

    @IsArray()
    @IsOptional()
    @IsString({ each: true })
    productIds: string[];
}