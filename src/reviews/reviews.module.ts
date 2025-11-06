import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Review } from './entities/review.entity';
import { ReviewService } from './reviews.service';
import { ReviewController } from './reviews.controller';
import { ReviewReply } from './entities/review-reply.entity';
import { Order } from 'src/orders/entities/order.entity';
import { Store } from 'src/stores/entities/store.entity';
import { Product } from 'src/products/entities/product.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Review, ReviewReply, Order, Store, Product]),   
  ],
  controllers: [ReviewController],
  providers: [ReviewService],
  exports: [ReviewService],              
})
export class ReviewsModule {}
