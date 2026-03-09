import { Controller, Post, Body, Headers } from '@nestjs/common';
import { ShiprocketService } from './shiprocket.service';

/**
 * Webhook controller at shprkt-orders/webhook so the URL does not contain
 * shiprocket/kartrocket/sr (required by Shiprocket webhook config).
 */
@Controller('shprkt-orders/webhook')
export class ShiprocketWebhookController {
  constructor(private readonly shiprocketService: ShiprocketService) {}

  @Post('delivery-tracking')
  deliveryTracking(
    @Headers('x-api-key') xApiKey: string,
    @Body() body: any,
  ) {
    return this.shiprocketService.deliveryTrackingWebhook(xApiKey ?? '', body);
  }
}
