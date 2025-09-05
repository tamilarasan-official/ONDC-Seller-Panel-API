import { PartialType } from '@nestjs/mapped-types';
import { CreateStoreBankDetailDto } from './create-store-bank-details.dto';

export class UpdateStoreBankDetailDto extends PartialType(
  CreateStoreBankDetailDto,
) {}
