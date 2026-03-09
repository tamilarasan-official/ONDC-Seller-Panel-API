import {
  Controller,
  Get,
  Post,
  Body,
  Query,
  UseGuards,
  ForbiddenException,
  Headers,
  Param,
} from '@nestjs/common';
import { ShiprocketService } from './shiprocket.service';
import { ShiprocketServiceabilityQueryDto } from './dto/serviceability-query.dto';
import { RegisterPickupByStoreDto } from './dto/register-pickup-by-store.dto';
import { ShiprocketCreateOrderPayload } from './interfaces/shiprocket-api.interface';
import { ShiprocketCancelOrderDto } from './dto/shiprocket-cancel-order.dto';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';

const VALAR_ORG_CODE = 'valar';

@Controller('shiprocket')
export class ShiprocketController {
  constructor(private readonly shiprocketService: ShiprocketService) {}

  private ensureValarOrg(orgCode: string): void {
    if ((orgCode ?? '').toLowerCase() !== VALAR_ORG_CODE) {
      throw new ForbiddenException(
        'Shiprocket integration is only available for organization code: valar',
      );
    }
  }

  /**
   * Check hyperlocal serviceability between pickup and delivery.
   * Query: pickup_postcode, delivery_postcode, lat_from, long_from, lat_to, long_to, optional mode_of_transport (2/3/4).
   * Only allowed for org-code: valar.
   */
  @Get('serviceability')
  @UseGuards(JwtAuthGuard)
  async serviceability(
    @Query() query: ShiprocketServiceabilityQueryDto,
    @Headers('org-code') orgCode: string,
  ) {
    this.ensureValarOrg(orgCode);
    return this.shiprocketService.checkServiceability(query);
  }

  /**
   * Register a pickup location for a store by store_id. Uses store address; fails if pickup already added for this store.
   * Only allowed for org-code: valar.
   */
  @Post('pickup')
  @UseGuards(JwtAuthGuard)
  async registerPickup(
    @Body() dto: RegisterPickupByStoreDto,
    @Headers('org-code') orgCode: string,
  ) {
    this.ensureValarOrg(orgCode);
    return this.shiprocketService.registerPickupForStore(dto.store_id);
  }

  /**
   * Proxy to create a Shiprocket order directly.
   * Only allowed for org-code: valar.
   */
  @Post('order/create')
  @UseGuards(JwtAuthGuard)
  async createOrder(
    @Body() payload: ShiprocketCreateOrderPayload,
    @Headers('org-code') orgCode: string,
  ) {
    this.ensureValarOrg(orgCode);
    return this.shiprocketService.createOrder(payload);
  }

  /**
   * Cancel Shiprocket order(s) by ids or awb_codes.
   * Only allowed for org-code: valar.
   */
  @Post('orders/cancel')
  @UseGuards(JwtAuthGuard)
  async cancelOrder(
    @Body() body: ShiprocketCancelOrderDto,
    @Headers('org-code') orgCode: string,
  ) {
    this.ensureValarOrg(orgCode);
    return this.shiprocketService.cancelOrder({
      ids: body.ids,
      awb_codes: body.awb_codes,
      reason: body.reason,
    });
  }

  /**
   * Fetch specific Shiprocket order details (proxy to /orders/show/{id}).
   * Only allowed for org-code: valar.
   */
  @Get('orders/:id')
  @UseGuards(JwtAuthGuard)
  async getOrderDetails(
    @Param('id') id: string,
    @Headers('org-code') orgCode: string,
  ) {
    this.ensureValarOrg(orgCode);
    const orderId = Number(id);
    return this.shiprocketService.getOrderDetails(orderId);
  }
}
