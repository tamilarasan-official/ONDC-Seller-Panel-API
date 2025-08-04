import { IsArray, IsNumber, IsOptional, IsString } from "class-validator";

export class FilterDto {
  @IsString()
  entity: string;

  @IsOptional()
  @IsArray()
  status?: string[];

  @IsOptional()
  @IsArray()
  category_id?: string[];

  @IsOptional()
  @IsNumber()
  page?: number;

  @IsOptional()
  @IsNumber()
  limit?: number;
}
