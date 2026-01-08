import { PartialType } from '@nestjs/swagger';
import { CreateExotelDto } from './create-exotel.dto';

export class UpdateExotelDto extends PartialType(CreateExotelDto) {}
