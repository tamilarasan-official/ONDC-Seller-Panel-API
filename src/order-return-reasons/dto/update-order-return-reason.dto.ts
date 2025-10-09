import { PartialType } from '@nestjs/swagger';
import { CreateOrderReturnReasonDto } from './create-order-return-reason.dto';

export class UpdateOrderReturnReasonDto extends PartialType(
  CreateOrderReturnReasonDto,
) {}
