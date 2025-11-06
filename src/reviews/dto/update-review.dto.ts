// update-review.dto.ts
import { PartialType } from '@nestjs/mapped-types';
import { CreateReviewDto } from './create-review.dto';
import { IsEnum } from 'class-validator';
import { ReviewStatus } from '../entities/review.entity';

export class UpdateReviewDto extends PartialType(CreateReviewDto) {}

export class UpdateReviewStatusDto {
  @IsEnum(['visible', 'hidden', 'flagged'])
  status: ReviewStatus;
}
