import { Controller, Get, Post, Patch, Delete, Body, Param, Query } from '@nestjs/common';
import { ReviewService } from './reviews.service';
import { CreateReviewDto } from './dto/create-review.dto';
import { UpdateReviewDto, UpdateReviewStatusDto } from './dto/update-review.dto';
import { ReviewFilterDto } from './dto/create-review.dto';
import { CreateReplyDto, UpdateReplyDto } from './dto/review-reply.dto';

@Controller('reviews')
export class ReviewController {
  constructor(private readonly reviewService: ReviewService) { }

  @Post()
  create(@Body() dto: CreateReviewDto) {
    return this.reviewService.create(dto);
  }

  @Get()
  findAll(@Query() filters: ReviewFilterDto) {
    return this.reviewService.findAll(filters);
  }

  @Get('/rating-summary')
  getRatingSummary(
    @Query('store_id') store_id?: number,
    @Query('product_id') product_id?: number,
  ) {
    return this.reviewService.getRatingSummary(store_id, product_id);
  }

  @Get(':id')
  findOne(@Param('id') id: number) {
    return this.reviewService.findOne(id);
  }

  @Patch(':id')
  update(@Param('id') id: number, @Body() dto: UpdateReviewDto) {
    return this.reviewService.update(id, dto);
  }

  @Patch(':id/status')
  updateStatus(@Param('id') id: number, @Body() dto: UpdateReviewStatusDto) {
    return this.reviewService.updateStatus(id, dto.status);
  }

  @Delete(':id')
  remove(@Param('id') id: number) {
    return this.reviewService.remove(id);
  }

  @Post(':id/replies')
  createReply(@Param('id') reviewId: number, @Body() dto: CreateReplyDto) {
    return this.reviewService.createReply({ ...dto, review_id: reviewId });
  }

  @Get(':id/replies')
  getReplies(@Param('id') reviewId: number) {
    return this.reviewService.findByReviewId(reviewId);
  }

  @Patch('replies/:id')
  updateReply(@Param('id') id: number, @Body() dto: UpdateReplyDto) {
    return this.reviewService.replyUpdate(id, dto);
  }
}
