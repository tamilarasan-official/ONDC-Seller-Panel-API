import { IsString, IsBoolean, IsInt, IsOptional, IsJSON } from 'class-validator';
import { Expose } from 'class-transformer';

export class CreateFieldAttributeDto {
  @IsString()
  @Expose()
  name: string;

  @IsInt()
  @Expose()
  type: number;

  @IsJSON()
  @Expose()
  options?: Record<string, any>; 
  
  @IsBoolean()
  @Expose()
  required: boolean;

  @IsInt()
  @Expose()
  categoryId: number; 
}
