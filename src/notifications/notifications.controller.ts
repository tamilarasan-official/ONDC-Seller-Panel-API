import {
  Controller,
  Post,
  Get,
  Patch,
  Body,
  Param,
  Query,
  UseGuards,
  Req,
  Delete,
} from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { FirebaseConfigService } from '../firebase/firebase-config.service';
import { RegisterStoreTokenDto } from './dto/register-store-token.dto';
import { SendStoreNotificationDto } from './dto/send-store-notification.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@Controller('notifications')
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(
    private readonly notificationsService: NotificationsService,
    private readonly firebaseConfigService: FirebaseConfigService,
  ) {}

  @Get('config')
  getFirebaseConfig() {
    return {
      success: true,
      message: 'Firebase web config retrieved successfully',
      statusCode: 200,
      data: this.firebaseConfigService.webConfig,
    };
  }

  @Post('register-store-token')
  registerStoreToken(
    @Body() registerStoreTokenDto: RegisterStoreTokenDto,
    @Req() req,
  ) {
    const userId = req.user.id;
    return this.notificationsService.registerStoreToken(
      userId,
      registerStoreTokenDto,
    );
  }

  @Delete('unregister-store-token/:storeId')
  unregisterStoreToken(
    @Param('storeId') storeId: number,
    @Body('token') token: string,
    @Req() req,
  ) {
    const userId = req.user.id;
    return this.notificationsService.unregisterStoreToken(
      userId,
      +storeId,
      token,
    );
  }

  @Post('send-store')
  sendStoreNotification(
    @Body() sendStoreNotificationDto: SendStoreNotificationDto,
  ) {
    return this.notificationsService.sendStoreNotification(
      sendStoreNotificationDto,
    );
  }

  @Get('store/:storeId')
  getStoreNotifications(
    @Param('storeId') storeId: number,
    @Req() req,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 20,
  ) {
    const userId = req.user.id;
    return this.notificationsService.getStoreNotifications(
      userId,
      +storeId,
      +page,
      +limit,
    );
  }

  @Patch(':id/read')
  markAsRead(@Param('id') id: number, @Req() req) {
    const userId = req.user.id;
    return this.notificationsService.markStoreNotificationAsRead(
      userId,
      +id,
    );
  }

  @Get('store/:storeId/unread-count')
  getUnreadCount(@Param('storeId') storeId: number, @Req() req) {
    const userId = req.user.id;
    return this.notificationsService.getUnreadNotificationCount(
      userId,
      +storeId,
    );
  }

  @Post('store/:storeId/activity')
  updateActivity(@Param('storeId') storeId: number, @Req() req) {
    const userId = req.user.id;
    this.notificationsService.updateUserActivity(userId, +storeId);
    return {
      success: true,
      message: 'Activity updated',
      statusCode: 200,
    };
  }

  // Admin endpoints for sending notifications
  @Post('send-order-notification')
  sendOrderNotification(
    @Body() body: { storeId: number; orderId: number; status: string },
  ) {
    return this.notificationsService.sendOrderNotificationToStore(
      body.storeId,
      body.orderId,
      body.status,
    );
  }

  @Post('send-invoice-notification')
  sendInvoiceNotification(
    @Body()
    body: { storeId: number; invoiceId: number; invoiceCode: string },
  ) {
    return this.notificationsService.sendInvoiceNotificationToStore(
      body.storeId,
      body.invoiceId,
      body.invoiceCode,
    );
  }

  @Post('send-promotion-notification')
  sendPromotionNotification(
    @Body()
    body: {
      storeId: number;
      title: string;
      message: string;
      promotionData?: any;
    },
  ) {
    return this.notificationsService.sendPromotionNotificationToStore(
      body.storeId,
      body.title,
      body.message,
      body.promotionData,
    );
  }

  @Post('send-system-notification')
  sendSystemNotification(
    @Body()
    body: {
      storeId: number;
      title: string;
      message: string;
      systemData?: any;
    },
  ) {
    return this.notificationsService.sendSystemNotificationToStore(
      body.storeId,
      body.title,
      body.message,
      body.systemData,
    );
  }
}
