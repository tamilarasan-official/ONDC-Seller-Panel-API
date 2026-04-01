import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { Repository } from 'typeorm';
import { Review } from './entities/review.entity';
import { CreateReviewDto, ReviewFilterDto } from './dto/create-review.dto';
import { UpdateReviewDto } from './dto/update-review.dto';
import { ReviewReply } from './entities/review-reply.entity';
import { CreateReplyDto, UpdateReplyDto } from './dto/review-reply.dto';
import { Order } from 'src/orders/entities/order.entity';
import { Store } from 'src/stores/entities/store.entity';
import { Product } from 'src/products/entities/product.entity';
import { ReviewStatus } from './entities/review.entity';
import { OutboundSyncQueueService } from 'src/outbound-sync/outbound-sync.queue.service';
import {
  OUTBOUND_DELIVERY_PARTNER_PATH_REVIEWS,
  OUTBOUND_JOB_TYPE_DELIVERY_PARTNER_REVIEW,
} from 'src/outbound-sync/outbound-sync.types';

@Injectable()
export class ReviewService {
  private readonly logger = new Logger(ReviewService.name);

  constructor(
    @InjectRepository(Review)
    private readonly reviewRepository: Repository<Review>,

    @InjectRepository(ReviewReply)
    private readonly reviewReplyRepository: Repository<ReviewReply>,

    @InjectRepository(Order)
    private readonly orderRepository: Repository<Order>,

    @InjectRepository(Store)
    private readonly storeRepository: Repository<Store>,

    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,

    private readonly outboundSyncQueueService: OutboundSyncQueueService,
  ) { }

  async create(dto: CreateReviewDto) {
    console.log('dto: ', dto);
    if (!dto.order_id) {
      throw new BadRequestException(`order_id is required`);
    }

    const externalOrderId = dto.order_id.trim();

    if (!externalOrderId || externalOrderId.length < 3) {
      throw new BadRequestException(`order_id must be a valid string`);
    }

    const order = await this.orderRepository.findOne({
      where: { external_order_id: externalOrderId },
      relations: ['store', 'order_items'],
    });

    if (!order) {
      throw new NotFoundException(`Order with external id '${externalOrderId}' not found`);
    }

    dto.order_id = order.external_order_id;
    dto.store_id = order.store.id;

    const billingPhone = order.billing_address_snapshot.phone;
    const shippingPhone = order.shipping_address_snapshot.phone;

    if (dto.user_phone !== billingPhone && dto.user_phone !== shippingPhone) {
      throw new BadRequestException(
        `Phone number '${dto.user_phone}' does not match this order's customer phone`
      );
    }

    if (dto.food_quality?.length) {
      const productIdsInOrder = order.order_items.map(i => i.product_id);

      for (const item of dto.food_quality) {
        if (!productIdsInOrder.map(Number).includes(Number(item.product_id))) {
          throw new BadRequestException(
            `Product ${item.product_id} does not belong to this order`
          );
        }

        if (item.rating < 1 || item.rating > 5) {
          console.log('item.rating: ', item.rating);
          throw new BadRequestException(
            `Invalid food_quality rating for product ${item.product_id}. Must be 1–5`
          );
        }
      }
    }

    const review = this.reviewRepository.create(dto);
    console.log('review: ', review);
    const saved = await this.reviewRepository.save(review);
    void this.notifyDeliveryPartnerReviewUpdated(saved).catch((err) =>
      this.logger.warn(`Delivery partner review sync failed: ${err?.message ?? err}`),
    );
    return saved;
  }

  async findAll(filters: ReviewFilterDto) {
    const page = filters.page || 1;
    const limit = filters.limit || 20;
    const skip = (page - 1) * limit;

    const query = this.reviewRepository.createQueryBuilder('review');

    if (filters.store_id) {
      query.andWhere('review.store_id = :store_id', { store_id: filters.store_id });
    }

    if (filters.user_phone) {
      query.andWhere('review.user_phone = :phone', { phone: filters.user_phone });
    }

    if (filters.status) {
      query.andWhere('review.status = :status', { status: filters.status });
    }

    if (filters.product_id) {
      query.andWhere(
        `EXISTS (
         SELECT 1 
         FROM jsonb_array_elements(review.food_quality) AS fq
         WHERE (fq->>'product_id')::int = :product_id
      )`,
        { product_id: filters.product_id }
      );
    }

    query.orderBy('review.created_at', 'DESC');

    const [data, total] = await query.skip(skip).take(limit).getManyAndCount();

    return {
      success: true,
      total,
      page,
      limit,
      data,
    };
  }

  async findOne(id: number) {
    const review = await this.reviewRepository.findOne({
      where: { id },
    });
    if (!review) throw new NotFoundException(`Review ID ${id} not found`);
    return review;
  }

  async update(id: number, dto: UpdateReviewDto) {
    const review = await this.findOne(id);
    Object.assign(review, dto);
    const saved = await this.reviewRepository.save(review);
    void this.notifyDeliveryPartnerReviewUpdated(saved).catch((err) =>
      this.logger.warn(`Delivery partner review sync failed: ${err?.message ?? err}`),
    );
    return saved;
  }

  async remove(id: number) {
    const review = await this.findOne(id);
    await this.reviewRepository.remove(review);
    return { message: 'Review deleted successfully' };
  }

  async findByReviewId(review_id: number) {
    return this.reviewReplyRepository.find({
      where: { review_id },
      order: { created_at: 'ASC' },
    });
  }

  async replyUpdate(id: number, dto: UpdateReplyDto) {
    const reply = await this.reviewReplyRepository.findOne({ where: { id } });

    if (!reply) {
      throw new NotFoundException(`Reply with ID ${id} not found`);
    }

    reply.reply_text = dto.reply_text;
    return this.reviewReplyRepository.save(reply);
  }

  async createReply(dto: CreateReplyDto) {
    const review = await this.reviewRepository.findOne({
      where: { id: dto.review_id },
    });

    if (!review) {
      throw new NotFoundException(`Review ${dto.review_id} not found`);
    }

    const reply = this.reviewReplyRepository.create(dto);

    return this.reviewReplyRepository.save(reply);
  }

  async getRatingSummary(store_id?: number, product_id?: number) {

    if (!store_id && !product_id) {
      throw new BadRequestException('store_id or product_id is required');
    }

    if (store_id) {
      const reviews = await this.reviewRepository.find({
        where: { store_id, status: 'visible' },
      });

      if (!reviews.length) {
        return {
          type: 'store',
          store_id,
          rating_count: 0,
          rating_sum: 0,
          rating_avg: 0,
          last_review: null,
        };
      }

      const rating_sum = reviews.reduce((sum, r) => sum + r.rating, 0);
      const rating_count = reviews.length;
      const rating_avg = rating_sum / rating_count;
      const last_review = reviews
        .sort((a, b) => b.created_at.getTime() - a.created_at.getTime())[0]
        .created_at;

      return {
        type: 'store',
        store_id,
        rating_count,
        rating_sum,
        rating_avg: Number(rating_avg.toFixed(2)),
        last_review,
      };
    }

    if (product_id) {
      const reviews = await this.reviewRepository
        .createQueryBuilder('review')
        .where('review.status = :status', { status: 'visible' })
        .andWhere(
          `EXISTS (
          SELECT 1 FROM jsonb_array_elements(review.food_quality) AS fq
          WHERE (fq->>'product_id')::int = :pid
        )`,
          { pid: product_id }
        )
        .getMany();

      let rating_count = 0;
      let rating_sum = 0;
      let last_review: Date | null = null;

      for (const review of reviews) {
        for (const fq of review.food_quality ?? []) {
          if (fq.product_id === Number(product_id)) {
            rating_count++;
            rating_sum += fq.rating;

            if (!last_review || review.created_at > last_review) {
              last_review = review.created_at;
            }
          }
        }
      }

      const rating_avg =
        rating_count > 0 ? Number((rating_sum / rating_count).toFixed(2)) : 0;

      return {
        type: 'product',
        product_id,
        rating_count,
        rating_sum,
        rating_avg,
        last_review,
      };
    }
  }

  async updateStatus(id: number, newStatus: ReviewStatus) {

    const review = await this.reviewRepository.findOne({
      where: { id },
    });

    if (!review) {
      throw new NotFoundException(`Review ${id} not found`);
    }

    const oldStatus = review.status;

    if (oldStatus === newStatus) {
      return { message: 'Status unchanged', review };
    }

    review.status = newStatus;
    await this.reviewRepository.save(review);

    return {
      message: `Review status updated successfully`,
      old_status: oldStatus,
      new_status: newStatus,
      review,
    };
  }

  private deliveryPartnerRatingFromAspects(aspects?: Record<string, number> | null): number {
    const raw = aspects?.delivery_speed;
    if (raw === undefined || raw === null || Number.isNaN(Number(raw))) {
      return 0;
    }
    const n = Math.round(Number(raw));
    if (n < 1 || n > 5) {
      return 0;
    }
    return n;
  }

  /** POST {TAZTY_DELIVERY_PARTNER_API_BASE_URL}/partner/reviews — same key as /partner/orders; event always review.updated. */
  private async notifyDeliveryPartnerReviewUpdated(review: Review): Promise<void> {
    const baseUrl = process.env.TAZTY_DELIVERY_PARTNER_API_BASE_URL?.trim();
    const apiKey = process.env.TAZTY_DELIVERY_PARTNER_API_KEY?.trim();
    if (!baseUrl || !apiKey) {
      return;
    }

    const externalOrderId = review.order_id?.trim();
    if (!externalOrderId) {
      return;
    }

    const order = await this.orderRepository.findOne({
      where: { external_order_id: externalOrderId },
    });
    if (!order) {
      this.logger.warn(`Delivery partner review sync skipped: no order for external_order_id=${externalOrderId}`);
      return;
    }

    const url = `${baseUrl.replace(/\/$/, '')}/partner/reviews`;
    const deliveryPartnerRating = this.deliveryPartnerRatingFromAspects(review.aspects);

    const payload = {
      event: 'review.updated' as const,
      order_code: String(order.order_code),
      external_order_id: order.external_order_id,
      seller_review_id: review.id,
      delivery_partner_rating: deliveryPartnerRating,
    };

    if (this.outboundSyncQueueService.isEnabled()) {
      const referenceId = `dp-review-${review.id}-${randomUUID()}`;
      await this.outboundSyncQueueService.enqueueOutboundJob({
        type: OUTBOUND_JOB_TYPE_DELIVERY_PARTNER_REVIEW,
        referenceId,
        target: 'delivery_partner',
        path: OUTBOUND_DELIVERY_PARTNER_PATH_REVIEWS,
        payload: payload as Record<string, unknown>,
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
      });
      return;
    }

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': apiKey,
      },
      body: JSON.stringify(payload),
    });

    const responseText = await response.text().catch(() => '');
    let data: any = {};
    if (responseText) {
      data = JSON.parse(responseText);
    }
    if (!response.ok) {
      const remoteMessage =
        typeof data?.message === 'string' && data.message.trim()
          ? data.message
          : responseText || '{}';
      throw new Error(
        `HTTP ${response.status} ${response.statusText || ''} | url=${url} | payload=${JSON.stringify(payload)} | response=${remoteMessage}`,
      );
    }
  }
}
