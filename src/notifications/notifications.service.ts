import {
  Injectable,
  Logger,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { StoreFcmToken } from './entities/store-fcm-token.entity';
import { StoreNotification } from './entities/store-notification.entity';
import { UserStoreNotificationStatus } from './entities/user-store-notification-status.entity';
import { UserFcmToken } from './entities/user-fcm-token.entity';
import { UserNotificationPreference } from './entities/user-notification-preference.entity';
import { FirebaseService } from '../firebase/firebase.service';
import { RegisterStoreTokenDto } from './dto/register-store-token.dto';
import { SendStoreNotificationDto } from './dto/send-store-notification.dto';
import { RegisterUserTokenDto } from './dto/register-user-token.dto';
import { UpdateNotificationPreferencesDto } from './dto/update-notification-preferences.dto';
import { ResponseDto } from '../shared/response.dto';
import { User } from '../users/entities/user.entity';
import { Store } from '../stores/entities/store.entity';
import {
  NOTIFICATION_ORDER_ELIGIBLE_ROLE_NAMES,
  NOTIFICATION_SUPER_ROLE_NAMES,
} from '../config/constants';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @InjectRepository(StoreFcmToken)
    private storeFcmTokenRepository: Repository<StoreFcmToken>,

    @InjectRepository(StoreNotification)
    private storeNotificationRepository: Repository<StoreNotification>,

    @InjectRepository(UserStoreNotificationStatus)
    private userNotificationStatusRepository: Repository<UserStoreNotificationStatus>,

    @InjectRepository(User)
    private userRepository: Repository<User>,

    @InjectRepository(Store)
    private storeRepository: Repository<Store>,

    @InjectRepository(UserFcmToken)
    private userFcmTokenRepository: Repository<UserFcmToken>,

    @InjectRepository(UserNotificationPreference)
    private userNotificationPreferenceRepository: Repository<UserNotificationPreference>,

    private firebaseService: FirebaseService,
  ) { }

  /** Throws ForbiddenException if user does not have any of the eligible roles for user-level notifications. */
  private async ensureEligibleRole(userId: number): Promise<User> {
    const user = await this.userRepository.findOne({
      where: { id: userId },
      relations: ['roles'],
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    const roleNames = (user.roles || []).map((r) => r.name);
    const hasEligible = NOTIFICATION_ORDER_ELIGIBLE_ROLE_NAMES.some((name) =>
      roleNames.includes(name),
    );
    if (!hasEligible) {
      throw new ForbiddenException(
        'Only Super Admin, Super User, Support Admin, or Fleet Admin can use this feature',
      );
    }
    return user;
  }


  async registerStoreToken(
    userId: number,
    registerStoreTokenDto: RegisterStoreTokenDto,
  ): Promise<ResponseDto<any>> {
    try {
      const user = await this.userRepository.findOne({
        where: { id: userId },
      });
      if (!user) {
        throw new NotFoundException('User not found');
      }

      const store = await this.storeRepository.findOne({
        where: { id: registerStoreTokenDto.store_id },
      });
      if (!store) {
        throw new NotFoundException('Store not found');
      }

      // Check if token already exists for this user and store
      let storeFcmToken = await this.storeFcmTokenRepository.findOne({
        where: {
          user: { id: userId },
          store: { id: registerStoreTokenDto.store_id },
          token: registerStoreTokenDto.token,
        },
      });

      if (storeFcmToken) {
        // Update existing token
        if (registerStoreTokenDto.device_id !== undefined) {
          storeFcmToken.device_id = registerStoreTokenDto.device_id;
        }
        if (registerStoreTokenDto.browser !== undefined) {
          storeFcmToken.browser = registerStoreTokenDto.browser;
        }

        if (registerStoreTokenDto.device_type !== undefined) {
          storeFcmToken.device_type = registerStoreTokenDto.device_type;
        }

        storeFcmToken.is_active = true;
        storeFcmToken.last_active = new Date();
        storeFcmToken.updated_at = new Date();
      } else {
        // Deactivate old tokens for same user/store/device
        await this.storeFcmTokenRepository.update(
          {
            user: { id: userId },
            store: { id: registerStoreTokenDto.store_id },
            device_id: registerStoreTokenDto.device_id,
          },
          { is_active: false },
        );

        // Create new token
        storeFcmToken = this.storeFcmTokenRepository.create({
          user,
          store,
          token: registerStoreTokenDto.token,
          device_type: registerStoreTokenDto.device_type || 'web',
          device_id: registerStoreTokenDto.device_id,
          browser: registerStoreTokenDto.browser,
          is_active: true,
          last_active: new Date(),
        });
      }

      await this.storeFcmTokenRepository.save(storeFcmToken);

      return new ResponseDto(
        true,
        'Store FCM token registered successfully',
        201,
      );
    } catch (error) {
      this.logger.error('Failed to register store FCM token:', error);
      return new ResponseDto(false, 'Failed to register store FCM token', 500);
    }
  }

  async unregisterStoreToken(
    userId: number,
    storeId: number,
    token?: string,
  ): Promise<ResponseDto<any>> {
    try {
      const whereCondition: any = {
        user: { id: userId },
        store: { id: storeId },
      };

      if (token) {
        whereCondition.token = token;
      }

      await this.storeFcmTokenRepository.update(whereCondition, {
        is_active: false,
      });

      return new ResponseDto(
        true,
        'Store FCM token unregistered successfully',
        200,
      );
    } catch (error) {
      this.logger.error('Failed to unregister store FCM token:', error);
      return new ResponseDto(
        false,
        'Failed to unregister store FCM token',
        500,
      );
    }
  }

  async unregisterAllStoreTokens(
    userId: number,
    token?: string,
  ): Promise<ResponseDto<any>> {
    try {
      const whereCondition: any = {
        user: { id: userId },
        // ✅ IMPORTANT: Restrict bulk logout cleanup to web tokens only.
        // Mobile apps (android/ios) use unregisterStoreToken per-store and should not be affected.
        device_type: 'web',
      };

      if (token) {
        whereCondition.token = token;
      }

      await this.storeFcmTokenRepository.update(whereCondition, {
        is_active: false,
      });

      return new ResponseDto(
        true,
        'All store FCM tokens unregistered successfully',
        200,
      );
    } catch (error) {
      this.logger.error('Failed to unregister all store FCM tokens:', error);
      return new ResponseDto(
        false,
        'Failed to unregister all store FCM tokens',
        500,
      );
    }
  }

  async sendStoreNotification(
    sendStoreNotificationDto: SendStoreNotificationDto,
  ): Promise<ResponseDto<any>> {
    try {
      let storeIds: number[] = [];

      if (sendStoreNotificationDto.store_id) {
        storeIds = [sendStoreNotificationDto.store_id];
      } else if (sendStoreNotificationDto.store_ids) {
        storeIds = sendStoreNotificationDto.store_ids;
      }

      if (storeIds.length === 0) {
        return new ResponseDto(false, 'No stores specified', 400);
      }

      // Create notification records for each store
      const storeNotifications = await Promise.all(
        storeIds.map(async (storeId) => {
          const store = await this.storeRepository.findOne({
            where: { id: storeId },
          });
          if (!store) {
            throw new NotFoundException(`Store with ID ${storeId} not found`);
          }

          return this.storeNotificationRepository.create({
            store,
            title: sendStoreNotificationDto.title,
            body: sendStoreNotificationDto.body,
            type: sendStoreNotificationDto.type,
            icon: sendStoreNotificationDto.icon,
            click_action: sendStoreNotificationDto.click_action,
            data: sendStoreNotificationDto.data,
          });
        }),
      );

      const savedNotifications = await this.storeNotificationRepository.save(
        storeNotifications,
      );

      // Optimized: fetch active store tokens and apply preference rule in SQL.
      // Rule: explicit false => blocked; true or missing row => allowed.
      const deliverableFcmTokens = await this.storeFcmTokenRepository
        .createQueryBuilder('token')
        .innerJoinAndSelect('token.store', 'store')
        .innerJoinAndSelect('token.user', 'user')
        .leftJoin(
          UserNotificationPreference,
          'pref',
          'pref.userId = user.id',
        )
        .where('token.is_active = :isActive', { isActive: true })
        .andWhere('store.id IN (:...storeIds)', { storeIds })
        .andWhere(
          '(pref.receive_order_notifications IS NULL OR pref.receive_order_notifications = :allow)',
          { allow: true },
        )
        .getMany();

      if (deliverableFcmTokens.length === 0) {
        return new ResponseDto(
          false,
          'No active FCM tokens found for specified stores',
          404,
        );
      }

      // Group tokens by store for tracking
      const tokensByStore = deliverableFcmTokens.reduce((acc, token) => {
        const storeId = token.store.id;
        if (!acc[storeId]) acc[storeId] = [];
        acc[storeId].push(token);
        return acc;
      }, {} as Record<number, StoreFcmToken[]>);

      let totalSent = 0;
      let totalFailed = 0;
      const allInvalidTokens: string[] = [];

      // Send notifications for each store
      for (const notification of savedNotifications) {
        const storeTokens = tokensByStore[notification.store.id] || [];

        if (storeTokens.length > 0) {
          const tokens = storeTokens.map((token) => token.token);
          const payload = {
            title: sendStoreNotificationDto.title,
            body: sendStoreNotificationDto.body,
            icon: sendStoreNotificationDto.icon,
            clickAction: sendStoreNotificationDto.click_action,
            data: sendStoreNotificationDto.data
              ? Object.fromEntries(
                Object.entries(sendStoreNotificationDto.data).map(
                  ([k, v]) => [k, String(v)],
                ),
              )
              : {},
          };

          const result =
            await this.firebaseService.sendNotificationToMultipleTokens(
              tokens,
              payload,
            );

          totalSent += result.successCount;
          totalFailed += result.failureCount;

          // Collect invalid tokens for cleanup
          if (result.invalidTokens && result.invalidTokens.length > 0) {
            allInvalidTokens.push(...result.invalidTokens);
          }

          // Update notification status
          await this.storeNotificationRepository.update(
            { id: notification.id },
            {
              is_sent: true,
              sent_at: new Date(),
              sent_count: result.successCount,
            },
          );

          // Create user notification status records for tracking read/unread
          // Deduplicate users to avoid unique constraint violation
          const uniqueUsers = new Map();
          storeTokens.forEach((token) => {
            if (!uniqueUsers.has(token.user.id)) {
              uniqueUsers.set(token.user.id, token.user);
            }
          });

          const userStatusRecords = Array.from(uniqueUsers.values()).map((user) =>
            this.userNotificationStatusRepository.create({
              user,
              notification,
              is_received: true,
            }),
          );

          await this.userNotificationStatusRepository.save(userStatusRecords);
        }
      }

      // Cleanup invalid tokens
      if (allInvalidTokens.length > 0) {
        await this.cleanupInvalidTokens(allInvalidTokens);
      }

      return new ResponseDto(
        true,
        'Store notifications sent successfully',
        200,
        {
          stores_notified: storeIds.length,
          users_sent: totalSent,
          users_failed: totalFailed,
          total_tokens: deliverableFcmTokens.length,
          invalid_tokens_cleaned: allInvalidTokens.length,
        },
      );
    } catch (error) {
      this.logger.error('Failed to send store notification:', error);
      return new ResponseDto(false, 'Failed to send store notification', 500);
    }
  }

  async getStoreNotifications(
    userId: number,
    storeId: number,
    page: number = 1,
    limit: number = 20,
  ): Promise<ResponseDto<any>> {
    try {
      // Get notifications for the store with user's read status
      const query = this.storeNotificationRepository
        .createQueryBuilder('notification')
        .leftJoinAndSelect('notification.store', 'store')
        .leftJoin(
          'notification.userNotificationStatuses',
          'status',
          'status.userId = :userId',
          { userId },
        )
        .addSelect(['status.is_read', 'status.is_received', 'status.read_at'])
        .where('store.id = :storeId', { storeId })
        .orderBy('notification.created_at', 'DESC')
        .skip((page - 1) * limit)
        .take(limit);

      const [notifications, total] = await query.getManyAndCount();

      // Transform notifications to include read status
      const transformedNotifications = notifications.map((notification) => ({
        id: notification.id,
        title: notification.title,
        body: notification.body,
        type: notification.type,
        icon: notification.icon,
        click_action: notification.click_action,
        data: notification.data,
        created_at: notification.created_at,
        is_read:
          notification.userNotificationStatuses?.[0]?.is_read || false,
        read_at: notification.userNotificationStatuses?.[0]?.read_at || null,
      }));

      return new ResponseDto(
        true,
        'Store notifications retrieved successfully',
        200,
        {
          notifications: transformedNotifications,
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
      );
    } catch (error) {
      this.logger.error('Failed to get store notifications:', error);
      return new ResponseDto(false, 'Failed to get store notifications', 500);
    }
  }

  async markStoreNotificationAsRead(
    userId: number,
    notificationId: number,
  ): Promise<ResponseDto<any>> {
    try {
      let status = await this.userNotificationStatusRepository.findOne({
        where: {
          user: { id: userId },
          notification: { id: notificationId },
        },
      });

      if (!status) {
        // Create status record if it doesn't exist
        const user = await this.userRepository.findOne({
          where: { id: userId },
        });
        const notification = await this.storeNotificationRepository.findOne({
          where: { id: notificationId },
        });

        if (!user || !notification) {
          return new ResponseDto(
            false,
            'User or notification not found',
            404,
          );
        }

        status = this.userNotificationStatusRepository.create({
          user,
          notification,
          is_read: true,
          read_at: new Date(),
        });
      } else {
        status.is_read = true;
        status.read_at = new Date();
      }

      await this.userNotificationStatusRepository.save(status);

      return new ResponseDto(true, 'Notification marked as read', 200);
    } catch (error) {
      this.logger.error('Failed to mark notification as read:', error);
      return new ResponseDto(
        false,
        'Failed to mark notification as read',
        500,
      );
    }
  }

  async getUnreadNotificationCount(
    userId: number,
    storeId: number,
  ): Promise<ResponseDto<any>> {
    try {
      // Get all notifications for the store
      const allNotifications = await this.storeNotificationRepository.find({
        where: { store: { id: storeId } },
      });

      if (allNotifications.length === 0) {
        return new ResponseDto(
          true,
          'Unread notification count retrieved',
          200,
          { count: 0 },
        );
      }

      // Get read status for this user with notification relation
      const readStatuses = await this.userNotificationStatusRepository.find({
        where: {
          user: { id: userId },
          notification: { id: In(allNotifications.map((n) => n.id)) },
          is_read: true,
        },
        relations: ['notification'],
      });

      const readNotificationIds = new Set(
        readStatuses.map((status) => status.notification.id),
      );

      // Count unread notifications (not in read list)
      const unreadCount = allNotifications.filter(
        (notification) => !readNotificationIds.has(notification.id),
      ).length;

      return new ResponseDto(
        true,
        'Unread notification count retrieved',
        200,
        { count: unreadCount },
      );
    } catch (error) {
      this.logger.error('Failed to get unread notification count:', error);
      return new ResponseDto(
        false,
        'Failed to get unread notification count',
        500,
      );
    }
  }

  async updateUserActivity(userId: number, storeId: number): Promise<void> {
    try {
      await this.storeFcmTokenRepository.update(
        {
          user: { id: userId },
          store: { id: storeId },
          is_active: true,
        },
        { last_active: new Date() },
      );
    } catch (error) {
      this.logger.error('Failed to update user activity:', error);
    }
  }

  // ---------- User-level (role-based) notifications ----------

  async registerUserToken(
    userId: number,
    dto: RegisterUserTokenDto,
  ): Promise<ResponseDto<any>> {
    try {
      await this.ensureEligibleRole(userId);

      const user = await this.userRepository.findOne({
        where: { id: userId },
      });
      if (!user) {
        throw new NotFoundException('User not found');
      }

      if (dto.device_id) {
        await this.userFcmTokenRepository.update(
          {
            user: { id: userId },
            device_id: dto.device_id,
            is_active: true,
          },
          { is_active: false },
        );
      }

      let userToken = await this.userFcmTokenRepository.findOne({
        where: {
          user: { id: userId },
          token: dto.token,
        },
      });

      if (userToken) {
        userToken.device_type = dto.device_type ?? userToken.device_type;
        userToken.device_id = dto.device_id ?? userToken.device_id;
        userToken.browser = dto.browser ?? userToken.browser;
        userToken.is_active = true;
        userToken.last_active = new Date();
        userToken.updated_at = new Date();
      } else {
        userToken = this.userFcmTokenRepository.create({
          user,
          token: dto.token,
          device_type: dto.device_type || 'web',
          device_id: dto.device_id,
          browser: dto.browser,
          is_active: true,
          last_active: new Date(),
        });
      }

      await this.userFcmTokenRepository.save(userToken);

      return new ResponseDto(
        true,
        'User FCM token registered successfully',
        201,
      );
    } catch (error) {
      if (error instanceof ForbiddenException || error instanceof NotFoundException) {
        throw error;
      }
      this.logger.error('Failed to register user FCM token:', error);
      return new ResponseDto(false, 'Failed to register user FCM token', 500);
    }
  }

  async unregisterUserToken(
    userId: number,
    token?: string,
  ): Promise<ResponseDto<any>> {
    try {
      await this.ensureEligibleRole(userId);

      const where: any = { user: { id: userId }, is_active: true };
      if (token) {
        where.token = token;
      }

      await this.userFcmTokenRepository.update(where, { is_active: false });

      return new ResponseDto(
        true,
        'User FCM token unregistered successfully',
        200,
      );
    } catch (error) {
      if (error instanceof ForbiddenException || error instanceof NotFoundException) {
        throw error;
      }
      this.logger.error('Failed to unregister user FCM token:', error);
      return new ResponseDto(false, 'Failed to unregister user FCM token', 500);
    }
  }

  async getNotificationPreferences(userId: number): Promise<ResponseDto<any>> {
    try {
      await this.ensureEligibleRole(userId);

      let prefs = await this.userNotificationPreferenceRepository.findOne({
        where: { user: { id: userId } },
      });

      if (!prefs) {
        const user = await this.userRepository.findOne({
          where: { id: userId },
        });
        if (!user) {
          throw new NotFoundException('User not found');
        }
        prefs = this.userNotificationPreferenceRepository.create({
          user,
          receive_order_notifications: false,
        });
        await this.userNotificationPreferenceRepository.save(prefs);
      }

      return new ResponseDto(
        true,
        'Preferences retrieved successfully',
        200,
        {
          receive_order_notifications: prefs.receive_order_notifications,
        },
      );
    } catch (error) {
      if (error instanceof ForbiddenException || error instanceof NotFoundException) {
        throw error;
      }
      this.logger.error('Failed to get notification preferences:', error);
      return new ResponseDto(false, 'Failed to get notification preferences', 500);
    }
  }

  async updateNotificationPreferences(
    userId: number,
    dto: UpdateNotificationPreferencesDto,
  ): Promise<ResponseDto<any>> {
    try {
      await this.ensureEligibleRole(userId);

      let prefs = await this.userNotificationPreferenceRepository.findOne({
        where: { user: { id: userId } },
      });

      if (!prefs) {
        const user = await this.userRepository.findOne({
          where: { id: userId },
        });
        if (!user) {
          throw new NotFoundException('User not found');
        }
        prefs = this.userNotificationPreferenceRepository.create({
          user,
          receive_order_notifications: dto.receive_order_notifications ?? false,
        });
      } else if (dto.receive_order_notifications !== undefined) {
        prefs.receive_order_notifications = dto.receive_order_notifications;
      }

      await this.userNotificationPreferenceRepository.save(prefs);

      return new ResponseDto(
        true,
        'Preferences updated successfully',
        200,
        {
          receive_order_notifications: prefs.receive_order_notifications,
        },
      );
    } catch (error) {
      if (error instanceof ForbiddenException || error instanceof NotFoundException) {
        throw error;
      }
      this.logger.error('Failed to update notification preferences:', error);
      return new ResponseDto(false, 'Failed to update notification preferences', 500);
    }
  }

  /** Admin: get another user's notification preferences. Admin must be Super Admin or Super User. */
  async getAdminNotificationPreferences(
    adminId: number,
    targetUserId: number,
  ): Promise<ResponseDto<any>> {
    try {
      const admin = await this.ensureEligibleRole(adminId);

      const targetUser = await this.userRepository.findOne({
        where: { id: targetUserId },
      });
      if (!targetUser) {
        throw new NotFoundException('Target user not found');
      }

      let prefs = await this.userNotificationPreferenceRepository.findOne({
        where: { user: { id: targetUserId } },
      });

      if (!prefs) {
        prefs = this.userNotificationPreferenceRepository.create({
          user: targetUser,
          receive_order_notifications: true,
          changed_by: admin,
        });
        await this.userNotificationPreferenceRepository.save(prefs);
      }

      return new ResponseDto(
        true,
        'Preferences retrieved successfully',
        200,
        {
          receive_order_notifications: prefs.receive_order_notifications,
        },
      );
    } catch (error) {
      if (error instanceof ForbiddenException || error instanceof NotFoundException) {
        throw error;
      }
      this.logger.error('Failed to get admin notification preferences:', error);
      return new ResponseDto(false, 'Failed to get notification preferences', 500);
    }
  }

  /** Admin: update another user's notification preferences. Admin must be Super Admin or Super User. */
  async updateAdminNotificationPreferences(
    adminId: number,
    targetUserId: number,
    dto: UpdateNotificationPreferencesDto,
  ): Promise<ResponseDto<any>> {
    try {
      const admin = await this.ensureEligibleRole(adminId);

      const targetUser = await this.userRepository.findOne({
        where: { id: targetUserId },
      });
      if (!targetUser) {
        throw new NotFoundException('Target user not found');
      }

      let prefs = await this.userNotificationPreferenceRepository.findOne({
        where: { user: { id: targetUserId } },
      });

      if (!prefs) {
        prefs = this.userNotificationPreferenceRepository.create({
          user: targetUser,
          receive_order_notifications: true,
          changed_by: admin,
        });
      } else {
        // New API behaviour: do not auto-toggle when value is omitted.
        if (dto.receive_order_notifications !== undefined) {
          prefs.receive_order_notifications = dto.receive_order_notifications;
        }
        prefs.changed_by = admin;
      }

      await this.userNotificationPreferenceRepository.save(prefs);

      return new ResponseDto(
        true,
        'Preferences updated successfully',
        200,
        {
          receive_order_notifications: prefs.receive_order_notifications,
        },
      );
    } catch (error) {
      if (error instanceof ForbiddenException || error instanceof NotFoundException) {
        throw error;
      }
      this.logger.error('Failed to update admin notification preferences:', error);
      return new ResponseDto(false, 'Failed to update notification preferences', 500);
    }
  }

  /**
   * Send order notification to eligible users (by role + preference + org access).
   * Super Admin/Super User get all orgs; others only orgs they have store access to.
   * Throws on FCM / DB errors so BullMQ workers can retry; callers that need sync-only
   * behaviour should wrap in try/catch (e.g. OrdersService fallback).
   */
  async sendOrderNotificationToEligibleUsers(
    storeId: number,
    orderId: number,
    status: string,
  ): Promise<void> {
    const store = await this.storeRepository.findOne({
      where: { id: storeId },
    });
    if (!store) {
      return;
    }

    const orgCode = store.organization_code;

    const eligibleUsers = await this.userRepository
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.roles', 'role')
      .leftJoinAndSelect('user.stores', 'userStore')
      .leftJoinAndSelect('userStore.store', 'store')
      .where('role.name IN (:...roleNames)', {
        roleNames: NOTIFICATION_ORDER_ELIGIBLE_ROLE_NAMES,
      })
      .distinct(true)
      .getMany();

    if (eligibleUsers.length === 0) {
      return;
    }

    const userIds = eligibleUsers.map((u) => u.id);
    const prefs = await this.userNotificationPreferenceRepository.find({
      where: { user: { id: In(userIds) } },
      relations: ['user'],
    });
    const prefByUserId = new Map(
      prefs.map((p) => [p.user.id, p.receive_order_notifications]),
    );

    const eligibleUserIds: number[] = [];

    for (const user of eligibleUsers as (User & {
      roles?: { name: string }[];
      stores?: { store?: { organization_code: string } }[];
    })[]) {
      // Keep previous flow for legacy users:
      // - missing preference row => allowed
      // - explicit false => blocked
      // - true => allowed
      const prefValue = prefByUserId.get(user.id);
      if (prefValue === false) {
        continue;
      }
      const roleNames = (user.roles || []).map((r) => r.name);
      const hasEligibleRole = NOTIFICATION_ORDER_ELIGIBLE_ROLE_NAMES.some(
        (name) => roleNames.includes(name),
      );
      if (!hasEligibleRole) {
        continue;
      }

      const hasSuperRole = NOTIFICATION_SUPER_ROLE_NAMES.some((name) =>
        roleNames.includes(name),
      );
      if (hasSuperRole) {
        eligibleUserIds.push(user.id);
        continue;
      }

      const hasAccessToOrg = (user.stores || []).some(
        (us) => us.store?.organization_code === orgCode,
      );
      if (hasAccessToOrg) {
        eligibleUserIds.push(user.id);
      }
    }

    if (eligibleUserIds.length === 0) {
      return;
    }

    const tokens = await this.storeFcmTokenRepository.find({
      where: {
        user: { id: In(eligibleUserIds) },
        is_active: true,
      },
    });

    if (tokens.length === 0) {
      return;
    }

    let title = '';
    let body = '';

    if (status === 'pending') {
      title = 'New Order Placed';
      body = `New Order #${orderId} has been placed. Please review the details below and prepare for fulfillment.`;
    } else if (status === 'cancelled') {
      title = 'Order Cancelled';
      body = `Order #${orderId} has been cancelled.`;
    } else if (status === 'billed') {
      title = 'Order Accepted';
      body = `Order #${orderId} has been accepted. Please prepare for fulfillment.`;
    } else if (status === 'delivered') {
      title = 'Order Delivered';
      body = `Order #${orderId} has been delivered`;
    } else {
      return;
    }

    const tokenStrings = tokens.map((t) => t.token);
    const payload = {
      title,
      body,
      icon: '/order-icon.png',
      clickAction: `/orders/${orderId}`,
      data: {
        store_id: String(storeId),
        order_id: String(orderId),
        status: String(status),
        type: 'order_update',
        organization_code: String(orgCode),
      },
    };

    const result = await this.firebaseService.sendNotificationToMultipleTokens(
      tokenStrings,
      payload,
    );

    if (result.successCount === 0 && tokenStrings.length > 0) {
      throw new Error(
        `Eligible user FCM: zero successes for order ${orderId} (failures=${result.failureCount})`,
      );
    }
  }

  // Helper methods for specific notification types
  async sendOrderNotificationToStore(
    storeId: number,
    orderId: number,
    status: string,
  ): Promise<void> {
    let title = '';
    let body = '';

    if (status === 'pending') {
      title = 'New Order Placed';
      body = `New Order #${orderId} has been placed. Please review the details below and prepare for fulfillment.`;
    } else if (status === 'cancelled') {
      title = 'Order Cancelled';
      body = `Order #${orderId} has been cancelled.`;
    } else if (status === 'billed') {
      title = 'Order Accepted';
      body = `Order #${orderId} has been accepted. Please prepare for fulfillment.`;
    } else if (status === 'delivered') {
      title = 'Order Delivered';
      body = `Order #${orderId} has been delivered`;
    }

    const res = await this.sendStoreNotification({
      store_id: storeId,
      title,
      body,
      type: 'order',
      icon: '/order-icon.png',
      click_action: `/orders/${orderId}`,
      data: {
        store_id: storeId,
        order_id: orderId.toString(),
        status,
        type: 'order_update',
      },
    });
    if (!res.success && res.statusCode >= 500) {
      throw new Error(
        res.message || `Store order notification failed (${res.statusCode})`,
      );
    }
  }

  async sendInvoiceNotificationToStore(
    storeId: number,
    invoiceId: number,
    invoiceCode: string,
  ): Promise<void> {
    await this.sendStoreNotification({
      store_id: storeId,
      title: 'New Invoice Generated',
      body: `Invoice ${invoiceCode} has been generated`,
      type: 'invoice',
      icon: '/invoice-icon.png',
      click_action: `/invoices/${invoiceId}`,
      data: {
        store_id: storeId,
        invoice_id: invoiceId.toString(),
        invoice_code: invoiceCode,
        type: 'new_invoice',
      },
    });
  }

  async sendPromotionNotificationToStore(
    storeId: number,
    title: string,
    message: string,
    promotionData?: any,
  ): Promise<void> {
    await this.sendStoreNotification({
      store_id: storeId,
      title: title,
      body: message,
      type: 'promotion',
      icon: '/promotion-icon.png',
      click_action: '/promotions',
      data: {
        store_id: storeId,
        type: 'promotion',
        ...promotionData,
      },
    });
  }

  async sendSystemNotificationToStore(
    storeId: number,
    title: string,
    message: string,
    systemData?: any,
  ): Promise<void> {
    await this.sendStoreNotification({
      store_id: storeId,
      title: title,
      body: message,
      type: 'system',
      icon: '/system-icon.png',
      click_action: '/dashboard',
      data: {
        store_id: storeId,
        type: 'system_alert',
        ...systemData,
      },
    });
  }

  // Cleanup invalid tokens
  async cleanupInvalidTokens(invalidTokens: string[]): Promise<void> {
    try {
      if (invalidTokens.length === 0) {
        return;
      }

      const result = await this.storeFcmTokenRepository.update(
        {
          token: In(invalidTokens),
          is_active: true,
        },
        {
          is_active: false,
        },
      );

      this.logger.log(
        `Cleaned up ${result.affected || 0} invalid FCM tokens`,
      );
    } catch (error) {
      this.logger.error('Failed to cleanup invalid tokens:', error);
    }
  }

  // Cleanup old inactive tokens
  async cleanupOldInactiveTokens(daysOld: number = 90): Promise<number> {
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysOld);

      const result = await this.storeFcmTokenRepository
        .createQueryBuilder()
        .delete()
        .from(StoreFcmToken)
        .where('is_active = :isActive', { isActive: false })
        .andWhere('updated_at < :cutoffDate', { cutoffDate })
        .execute();

      const deletedCount = result.affected || 0;
      this.logger.log(
        `Cleaned up ${deletedCount} old inactive FCM tokens (older than ${daysOld} days)`,
      );

      return deletedCount;
    } catch (error) {
      this.logger.error('Failed to cleanup old inactive tokens:', error);
      return 0;
    }
  }

  // Get token statistics
  async getTokenStats(storeId: number): Promise<ResponseDto<any>> {
    try {
      const tokens = await this.storeFcmTokenRepository.find({
        where: { store: { id: storeId } },
      });

      const stats = {
        total: tokens.length,
        active: tokens.filter((t) => t.is_active).length,
        inactive: tokens.filter((t) => !t.is_active).length,
        byDeviceType: tokens.reduce((acc, token) => {
          const type = token.device_type || 'unknown';
          acc[type] = (acc[type] || 0) + 1;
          return acc;
        }, {} as Record<string, number>),
      };

      return new ResponseDto(
        true,
        'Token statistics retrieved successfully',
        200,
        stats,
      );
    } catch (error) {
      this.logger.error('Failed to get token statistics:', error);
      return new ResponseDto(
        false,
        'Failed to get token statistics',
        500,
      );
    }
  }
}