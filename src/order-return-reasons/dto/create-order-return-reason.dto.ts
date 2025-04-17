import { IsNotEmpty, IsString } from 'class-validator';

export class CreateOrderReturnReasonDto {
  @IsString()
  @IsNotEmpty()
  code: string;

  @IsString()
  @IsNotEmpty()
  reason: string;
}
