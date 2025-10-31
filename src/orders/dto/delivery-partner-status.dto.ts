import { IsString, IsNotEmpty, IsOptional, IsObject, ValidateNested, IsNumber } from 'class-validator';
import { Type } from 'class-transformer';

class AgentDetailsDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  phone?: string;

  @IsString()
  @IsOptional()
  vehicle_number?: string;

  @IsString()
  @IsOptional()
  eta?: string;

  @IsString()
  @IsOptional()
  photo?: string;
}

export class DeliveryPartnerStatusDto {
  @IsNumber()
  @IsNotEmpty()
  @Type(() => Number)
  id: number;

  @IsString()
  @IsNotEmpty()
  external_ref: string;

  @IsString()
  @IsNotEmpty()
  status: string;

  @IsString()
  @IsOptional()
  preparation_time?: string;

  @IsString()
  @IsOptional()
  estimated_delivery_time?: string;

  @IsObject()
  @ValidateNested()
  @Type(() => AgentDetailsDto)
  @IsOptional()
  agent_details?: AgentDetailsDto;

  @IsString()
  @IsOptional()
  delay_reason?: string;

  @IsString()
  @IsOptional()
  delivery_reference_id?: string;

  @IsString()
  @IsOptional()
  pickup_code?: string;

  @IsString()
  @IsOptional()
  delivery_code?: string;
}

