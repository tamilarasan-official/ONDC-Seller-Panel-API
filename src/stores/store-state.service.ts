import {
  Injectable,
  NotFoundException,
  Logger,
  BadRequestException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import {
  DataSource,
  QueryRunner,
  Repository,
  LessThanOrEqual,
  EntityManager,
  In,
} from 'typeorm';
import { Store } from './entities/store.entity';
import { StoreStatusOverride } from './entities/store-status-override.entity';
import { StoreOperationalState } from './entities/store-operational-state.entity';
import { StoreOutboxEvent } from './entities/store-outbox-event.entity';
import { StoreTiming } from './entities/store-timing.entity';
import { StoreAvailableDay } from './entities/store-available-day.entity';
import { StoreHoliday } from './entities/store-holiday.entity';
import {
  StoreWebhookOutbox,
  StoreWebhookStatus,
} from './entities/store-webhook-outbox.entity';
import { PutOverrideDto, OverrideResponseDto, StoreStateResponseDto } from './dto/put-override.dto';
import {
  EffectiveStatus,
  OverrideState,
  EVENT_TYPE_STORE_STATE_CHANGED,
  DEFAULT_TTL_SECONDS,
} from './constants/store-state.constants';
import { ResponseDto } from 'src/shared/response.dto';
import { addDays } from 'date-fns';
import { formatInTimeZone } from 'date-fns-tz';
import { OutboundSyncQueueService } from 'src/outbound-sync/outbound-sync.queue.service';
import { OUTBOUND_JOB_TYPE_BUYER_STORE_WEBHOOK } from 'src/outbound-sync/outbound-sync.types';
import { User } from 'src/users/entities/user.entity';

const IST_TIMEZONE = 'Asia/Kolkata';

@Injectable()
export class StoreStateService {
  private readonly logger = new Logger(StoreStateService.name);

  constructor(
    @InjectRepository(Store)
    private readonly storeRepository: Repository<Store>,
    @InjectRepository(StoreStatusOverride)
    private readonly overrideRepository: Repository<StoreStatusOverride>,
    @InjectRepository(StoreOperationalState)
    private readonly operationalStateRepository: Repository<StoreOperationalState>,
    @InjectRepository(StoreOutboxEvent)
    private readonly outboxRepository: Repository<StoreOutboxEvent>,
    @InjectRepository(StoreTiming)
    private readonly timingRepository: Repository<StoreTiming>,
    @InjectRepository(StoreAvailableDay)
    private readonly availableDayRepository: Repository<StoreAvailableDay>,
    @InjectRepository(StoreHoliday)
    private readonly holidayRepository: Repository<StoreHoliday>,
    @InjectRepository(StoreWebhookOutbox)
    private readonly webhookOutboxRepository: Repository<StoreWebhookOutbox>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly dataSource: DataSource, // API connection pool
    @InjectDataSource('worker')
    private readonly workerDataSource: DataSource, // Worker connection pool
    private readonly outboundSyncQueueService: OutboundSyncQueueService,
  ) {}

  /**
   * Check if store schedule is open at a given time
   * Store opening/closing times are time-of-day values in LOCAL time (IST) - e.g., "09:00" to "22:00"
   * Since store and customers are in the same city, schedule times are in local timezone
   * Input 'at' is in UTC, but we convert to IST for comparison
   */
  async isScheduleOpenNow(storeId: number, at: Date): Promise<boolean> {
    const store = await this.storeRepository.findOne({
      where: { id: storeId },
      relations: ['timing', 'availableDays', 'holidays'],
    });

    if (!store || !store.timing) {
      return false;
    }

    const istDateStr = formatInTimeZone(at, IST_TIMEZONE, 'yyyy-MM-dd');
    const istTimeStr = formatInTimeZone(at, IST_TIMEZONE, 'HH:mm:ss');
    const [istHours, istMinutes] = istTimeStr.split(':').map(Number);
    const [istYear, istMonth, istDay] = istDateStr.split('-').map(Number);
    const dayOfWeek = new Date(istYear, istMonth - 1, istDay).getDay();

    const holidays = store.holidays || [];
    const isHoliday = holidays.some(
      (holiday) => {
        const holidayDate = new Date(holiday.date);
        const holidayDateStr = formatInTimeZone(holidayDate, IST_TIMEZONE, 'yyyy-MM-dd');
        return holidayDateStr === istDateStr;
      },
    );

    if (isHoliday) {
      return false;
    }

    const availableDays = store.availableDays || [];
    const isAvailableDay = availableDays.some((ad) => ad.day === dayOfWeek);

    if (!isAvailableDay) {
      return false;
    }

    try {
      const [openingHours, openingMinutes] = store.timing.opening_time.split(':').map(Number);
      const [closingHours, closingMinutes] = store.timing.closing_time.split(':').map(Number);
      
      const currentTimeMinutes = istHours * 60 + istMinutes;
      const openingTimeMinutes = openingHours * 60 + openingMinutes;
      const closingTimeMinutes = closingHours * 60 + closingMinutes;
      
      if (closingTimeMinutes >= openingTimeMinutes) {
        return currentTimeMinutes >= openingTimeMinutes && currentTimeMinutes <= closingTimeMinutes;
      } else {
        return currentTimeMinutes >= openingTimeMinutes || currentTimeMinutes <= closingTimeMinutes;
      }
    } catch (error) {
      this.logger.warn(`Failed to parse store timing for store ${storeId}: ${error.message}`);
      return false;
    }
  }

  /**
   * Get today's schedule status for a store (holiday and available day in IST).
   * Used to validate override: do not allow OPEN override on holiday or when store is closed today.
   */
  private async getTodayScheduleStatus(
    storeId: number,
    at: Date,
  ): Promise<{ isHoliday: boolean; isAvailableDay: boolean }> {
    const store = await this.storeRepository.findOne({
      where: { id: storeId },
      relations: ['timing', 'availableDays', 'holidays'],
    });
    const istDateStr = formatInTimeZone(at, IST_TIMEZONE, 'yyyy-MM-dd');
    const [istYear, istMonth, istDay] = istDateStr.split('-').map(Number);
    const dayOfWeek = new Date(istYear, istMonth - 1, istDay).getDay();

    if (!store) {
      return { isHoliday: false, isAvailableDay: false };
    }

    const isHoliday = (store.holidays || []).some((holiday) => {
      const holidayDateStr = formatInTimeZone(new Date(holiday.date), IST_TIMEZONE, 'yyyy-MM-dd');
      return holidayDateStr === istDateStr;
    });

    const isAvailableDay = (store.availableDays || []).some((ad) => ad.day === dayOfWeek);

    return { isHoliday, isAvailableDay };
  }

  /**
   * Get today's closing time for the store (returns UTC Date)
   * Store closing time is a time-of-day value in LOCAL time (IST)
   * Since store and customers are in the same city, schedule times are in local timezone
   */
  private async getTodayClosingTime(storeId: number, at: Date): Promise<Date | null> {
    try {
      const store = await this.storeRepository.findOne({
        where: { id: storeId },
        relations: ['timing', 'availableDays', 'holidays'],
      });

      if (!store || !store.timing) {
        return null;
      }

      const istDateStr = formatInTimeZone(at, IST_TIMEZONE, 'yyyy-MM-dd');
      const [istYear, istMonth, istDay] = istDateStr.split('-').map(Number);
      const todayIST = new Date(istYear, istMonth - 1, istDay);
      const dayOfWeek = todayIST.getDay();

      const holidays = store.holidays || [];
      const isHoliday = holidays.some(
        (holiday) => {
          const holidayDate = new Date(holiday.date);
          const holidayDateStr = formatInTimeZone(holidayDate, IST_TIMEZONE, 'yyyy-MM-dd');
          return holidayDateStr === istDateStr;
        },
      );

      if (isHoliday) {
        return null;
      }

      const availableDays = store.availableDays || [];
      const isAvailable = availableDays.some((ad) => ad.day === dayOfWeek);

      if (!isAvailable) {
        return null;
      }

      const [closingHours, closingMinutes] = store.timing.closing_time.split(':').map(Number);
      const closingTimeMinutes = closingHours * 60 + closingMinutes;

      const closingTimeIST = new Date(todayIST.getTime() + closingTimeMinutes * 60 * 1000);
      return new Date(closingTimeIST.getTime() - (5.5 * 60 * 60 * 1000));
    } catch (error) {
      this.logger.warn(`Failed to get today's closing time for store ${storeId}: ${error.message}`);
      return null;
    }
  }

  /**
   * Calculate next schedule boundary (opening or closing time) - returns UTC Date
   * Store opening/closing times are time-of-day values in LOCAL time (IST)
   * Since store and customers are in the same city, schedule times are in local timezone
   */
  private async calculateNextScheduleBoundary(
    storeId: number,
    from: Date,
  ): Promise<Date | null> {
    const store = await this.storeRepository.findOne({
      where: { id: storeId },
      relations: ['timing', 'availableDays', 'holidays'],
    });

    if (!store || !store.timing) {
      return null;
    }

    const istDateStr = formatInTimeZone(from, IST_TIMEZONE, 'yyyy-MM-dd');
    const istTimeStr = formatInTimeZone(from, IST_TIMEZONE, 'HH:mm:ss');
    const [istHours, istMinutes] = istTimeStr.split(':').map(Number);
    const [istYear, istMonth, istDay] = istDateStr.split('-').map(Number);
    const todayIST = new Date(istYear, istMonth - 1, istDay);
    const dayOfWeek = todayIST.getDay();
    const currentTime = istHours * 60 + istMinutes;

    try {
      const [openingHours, openingMinutes] = store.timing.opening_time.split(':').map(Number);
      const [closingHours, closingMinutes] = store.timing.closing_time.split(':').map(Number);

      const openingTimeMinutes = openingHours * 60 + openingMinutes;
      const closingTimeMinutes = closingHours * 60 + closingMinutes;

      if (currentTime < openingTimeMinutes) {
        const openingTimeIST = new Date(todayIST.getTime() + openingTimeMinutes * 60 * 1000);
        return new Date(openingTimeIST.getTime() - (5.5 * 60 * 60 * 1000));
      }

      if (currentTime >= closingTimeMinutes) {
        for (let i = 0; i < 7; i++) {
          const checkDayIST = addDays(todayIST, i + 1);
          const checkDayOfWeek = checkDayIST.getDay();
          const availableDays = store.availableDays || [];
          const holidays = store.holidays || [];

          const checkDayISTStr = formatInTimeZone(new Date(checkDayIST.getTime() + (5.5 * 60 * 60 * 1000)), IST_TIMEZONE, 'yyyy-MM-dd');
          const isAvailable = availableDays.some((ad) => ad.day === checkDayOfWeek);
          const isHoliday = holidays.some(
            (h) => {
              const holidayDate = new Date(h.date);
              const holidayDateStr = formatInTimeZone(holidayDate, IST_TIMEZONE, 'yyyy-MM-dd');
              return holidayDateStr === checkDayISTStr;
            },
          );

          if (isAvailable && !isHoliday) {
            const nextOpeningIST = new Date(checkDayIST.getTime() + openingTimeMinutes * 60 * 1000);
            return new Date(nextOpeningIST.getTime() - (5.5 * 60 * 60 * 1000));
          }
        }
      }

      const closingTimeIST = new Date(todayIST.getTime() + closingTimeMinutes * 60 * 1000);
      return new Date(closingTimeIST.getTime() - (5.5 * 60 * 60 * 1000));
    } catch (error) {
      this.logger.warn(`Failed to calculate next schedule boundary for store ${storeId}: ${error.message}`);
      return null;
    }
  }

  /**
   * Compute effective status based on precedence rules
   * Note: Store status must be "active" for operational state to be computed.
   * If store status is "pending" or "inactive", returns CLOSED.
   */
  computeEffectiveStatus(
    now: Date,
    scheduleOpen: boolean,
    override: { state: OverrideState; expiresAt: Date } | null,
    storeStatus?: string,
  ): EffectiveStatus {
    if (storeStatus && (storeStatus === 'pending' || storeStatus === 'inactive')) {
      return 'CLOSED';
    }

    if (override && override.state === 'OFFLINE' && override.expiresAt > now) {
      return 'TEMP_CLOSED';
    }

    if (override && override.state === 'ONLINE' && override.expiresAt > now) {
      return 'OPEN';
    }

    if (scheduleOpen) {
      return 'OPEN';
    }

    return 'CLOSED_BY_SCHEDULE';
  }

  /**
   * Calculate next change at time
   */
  calcNextChangeAt(
    nextScheduleBoundary: Date | null,
    overrideExpiresAt: Date | null,
  ): Date | null {
    if (!nextScheduleBoundary && !overrideExpiresAt) {
      return null;
    }

    if (!nextScheduleBoundary) {
      return overrideExpiresAt;
    }

    if (!overrideExpiresAt) {
      return nextScheduleBoundary;
    }

    return nextScheduleBoundary < overrideExpiresAt
      ? nextScheduleBoundary
      : overrideExpiresAt;
  }

  /**
   * Set override for a store
   */
  async setOverride(
    storeId: number,
    dto: PutOverrideDto,
    actorUserId: number,
  ): Promise<OverrideResponseDto> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const store = await queryRunner.manager.findOne(Store, {
        where: { id: storeId },
      });

      if (!store) {
        throw new NotFoundException(`Store with ID ${storeId} not found`);
      }

      if (store.status !== 'active') {
        throw new BadRequestException(
          `Cannot set override for store with status "${store.status}". Store must be active to set operational state override.`,
        );
      }

      if(store.organization_code !== 'tazty') {
        throw new BadRequestException(
          `Cannot set override for store with organization code "${store.organization_code}". Store must be from organization code ${store.organization_code} to set operational state override.`,
        );
      }

      const actorUser = await queryRunner.manager.findOne(User, {
        where: { id: actorUserId },
      });

      const now = new Date();

      if (dto.state === 'ONLINE') {
        const { isHoliday, isAvailableDay } = await this.getTodayScheduleStatus(storeId, now);
        if (isHoliday) {
          throw new BadRequestException('Store is on holiday.');
        }
        if (!isAvailableDay) {
          throw new BadRequestException('Store is closed today.');
        }
      }

      // Override expiry is for today only, capped at store closing time (never exceed it)
      let expiresAt: Date;
      let ttlSeconds: number;

      if (dto.state === 'ONLINE' && !dto.ttl_seconds) {
        const todayClosingTime = await this.getTodayClosingTime(storeId, now);
        
        if (todayClosingTime && todayClosingTime > now) {
          expiresAt = todayClosingTime;
          ttlSeconds = Math.floor((todayClosingTime.getTime() - now.getTime()) / 1000);
        } else {
          ttlSeconds = DEFAULT_TTL_SECONDS;
          expiresAt = new Date(now.getTime() + ttlSeconds * 1000);
        }
      } else {
        ttlSeconds = dto.ttl_seconds || DEFAULT_TTL_SECONDS;
        expiresAt = new Date(now.getTime() + ttlSeconds * 1000);

        if (dto.state === 'ONLINE') {
          const todayClosingTime = await this.getTodayClosingTime(storeId, now);
          if (todayClosingTime && expiresAt > todayClosingTime) {
            expiresAt = todayClosingTime;
            ttlSeconds = Math.floor((todayClosingTime.getTime() - now.getTime()) / 1000);
          }
        } else if (dto.state === 'OFFLINE') {
          const todayClosingTime = await this.getTodayClosingTime(storeId, now);
          if (todayClosingTime && todayClosingTime > now && expiresAt > todayClosingTime) {
            expiresAt = todayClosingTime;
            ttlSeconds = Math.floor((todayClosingTime.getTime() - now.getTime()) / 1000);
          }
        }
      }

      await queryRunner.manager.save(StoreStatusOverride, {
        storeId,
        state: dto.state,
        reason_code: dto.reason_code || null,
        note: dto.note || null,
        ttl_seconds: ttlSeconds,
        expires_at: expiresAt,
        actorUserId,
      });

      const override = {
        state: dto.state as OverrideState,
        expiresAt,
      };
      const scheduleOpen = await this.isScheduleOpenNow(storeId, now);
      const effective = this.computeEffectiveStatus(now, scheduleOpen, override, store.status);
      const nextScheduleBoundary = await this.calculateNextScheduleBoundary(storeId, now);
      const nextChangeAt = this.calcNextChangeAt(nextScheduleBoundary, expiresAt);

      const previousState = await queryRunner.manager.findOne(StoreOperationalState, {
        where: { storeId },
      });

      await queryRunner.manager.save(StoreOperationalState, {
        storeId,
        effective_status: effective,
        next_change_at: nextChangeAt,
        computedAt: now,
      });

      if (!previousState || previousState.effective_status !== effective) {
        await queryRunner.manager.save(StoreOutboxEvent, {
          storeId,
          type: EVENT_TYPE_STORE_STATE_CHANGED,
          payload: {
            store_id: storeId,
            from: previousState?.effective_status || null,
            to: effective,
            reason_code: dto.reason_code || null,
            note: dto.note || null,
            expires_at: override.state === 'OFFLINE' ? expiresAt.toISOString() : null,
            occurred_at: now.toISOString(),
            actor_user_id: actorUserId,
            actor_user_name: actorUser?.name?.trim() || 'NA',
          },
          processedAt: null,
        });

        const buyerMessage = dto.note || null;

        if (effective === 'OPEN') {
          await this.queueStoreTimingStatusToBuyer(
            queryRunner.manager,
            storeId,
            effective,
            null,
            nextChangeAt,
            buyerMessage,
          );
        } else if (effective === 'TEMP_CLOSED') {
          await this.queueStoreTimingStatusToBuyer(
            queryRunner.manager,
            storeId,
            effective,
            now,
            expiresAt,
            buyerMessage,
          );
        } else {
          await this.queueStoreTimingStatusToBuyer(
            queryRunner.manager,
            storeId,
            effective,
            null,
            nextChangeAt,
            buyerMessage,
          );
        }
      }

      await queryRunner.commitTransaction();

      this.logger.log(
        `Override set for store ${storeId} by user ${actorUserId}: ${effective}`,
      );

      const expiresAtIST = expiresAt
        ? formatInTimeZone(expiresAt, IST_TIMEZONE, "yyyy-MM-dd'T'HH:mm:ss.SSSXXX")
        : null;
      const expiresAtUTC = expiresAt ? expiresAt.toISOString() : null;

      return {
        effective_status: effective,
        expires_at: expiresAtIST,
        expires_at_utc: expiresAtUTC,
      };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      this.logger.error(`Failed to set override for store ${storeId}: ${error.message}`, error.stack);
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * Clear override for a store
   */
  async clearOverride(
    storeId: number,
    actorUserId: number,
  ): Promise<OverrideResponseDto> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const store = await queryRunner.manager.findOne(Store, {
        where: { id: storeId },
      });

      if (!store) {
        throw new NotFoundException(`Store with ID ${storeId} not found`);
      }

      if (store.status !== 'active') {
        throw new BadRequestException(
          `Cannot clear override for store with status "${store.status}". Store must be active to clear operational state override.`,
        );
      }

      const actorUser = await queryRunner.manager.findOne(User, {
        where: { id: actorUserId },
      });

      const previousState = await queryRunner.manager.findOne(StoreOperationalState, {
        where: { storeId },
      });

      await queryRunner.manager.delete(StoreStatusOverride, { storeId });

      const now = new Date();
      const scheduleOpen = await this.isScheduleOpenNow(storeId, now);
      const effective = this.computeEffectiveStatus(now, scheduleOpen, null, store.status);
      const nextScheduleBoundary = await this.calculateNextScheduleBoundary(storeId, now);
      const nextChangeAt = this.calcNextChangeAt(nextScheduleBoundary, null);

      await queryRunner.manager.save(StoreOperationalState, {
        storeId,
        effective_status: effective,
        next_change_at: nextChangeAt,
        computedAt: now,
      });

      if (!previousState || previousState.effective_status !== effective) {
        await queryRunner.manager.save(StoreOutboxEvent, {
          storeId,
          type: EVENT_TYPE_STORE_STATE_CHANGED,
          payload: {
            store_id: storeId,
            from: previousState?.effective_status || null,
            to: effective,
            reason_code: null,
            note: null,
            expires_at: null,
            occurred_at: now.toISOString(),
            actor_user_id: actorUserId,
            actor_user_name: actorUser?.name?.trim() || 'NA',
          },
          processedAt: null,
        });

        await this.queueStoreTimingStatusToBuyer(
          queryRunner.manager,
          storeId,
          effective,
          null,
          nextChangeAt,
          null,
        );
      }

      await queryRunner.commitTransaction();

      this.logger.log(
        `Override cleared for store ${storeId} by user ${actorUserId}: ${effective}`,
      );

      return {
        effective_status: effective,
        expires_at: null,
        expires_at_utc: null,
      };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      this.logger.error(`Failed to clear override for store ${storeId}: ${error.message}`, error.stack);
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * Get effective state for a store
   */
  async getEffectiveState(storeId: number): Promise<StoreStateResponseDto> {
    const store = await this.storeRepository.findOne({
      where: { id: storeId },
    });

    if (!store) {
      throw new NotFoundException(`Store with ID ${storeId} not found`);
    }

    const state = await this.operationalStateRepository.findOne({
      where: { storeId },
    });

    if (store.status === 'pending' || store.status === 'inactive') {
      return {
        effective_status: 'CLOSED',
        next_change_at: null,
        next_change_at_utc: null,
      };
    }

    if (!state) {
      const now = new Date();
      const scheduleOpen = await this.isScheduleOpenNow(storeId, now);
      const effective = this.computeEffectiveStatus(now, scheduleOpen, null, store.status);
      const nextScheduleBoundary = await this.calculateNextScheduleBoundary(storeId, now);
      const nextChangeAt = this.calcNextChangeAt(nextScheduleBoundary, null);

      await this.operationalStateRepository.save({
        storeId,
        effective_status: effective,
        next_change_at: nextChangeAt,
        computedAt: now,
      });

      const nextChangeAtIST = nextChangeAt
        ? formatInTimeZone(nextChangeAt, IST_TIMEZONE, "yyyy-MM-dd'T'HH:mm:ss.SSSXXX")
        : null;
      const nextChangeAtUTC = nextChangeAt ? nextChangeAt.toISOString() : null;

      return {
        effective_status: effective,
        next_change_at: nextChangeAtIST,
        next_change_at_utc: nextChangeAtUTC,
      };
    }

    const nextChangeAtIST = state.next_change_at
      ? formatInTimeZone(state.next_change_at, IST_TIMEZONE, "yyyy-MM-dd'T'HH:mm:ss.SSSXXX")
      : null;
    const nextChangeAtUTC = state.next_change_at ? state.next_change_at.toISOString() : null;

    return {
      effective_status: state.effective_status,
      next_change_at: nextChangeAtIST,
      next_change_at_utc: nextChangeAtUTC,
    };
  }

  async getOverrideLogs(
    page: number = 1,
    limit: number = 20,
    storeId?: number,
    orgCode?: string,
  ): Promise<{
    logs: Array<{
      source: 'STORE_STATUS_OVERRIDE' | 'STORE_OUTBOX_EVENT';
      store_id: number;
      store_name: string;
      store_status: string;
      override_state: 'ONLINE' | 'OFFLINE';
      reason_code: string | null;
      note: string | null;
      ttl_seconds: number;
      expires_at: string;
      created_at: string;
      updated_at: string;
      actor_user_id: number | null;
      actor_user_name: string;
    }>;
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.max(1, Math.min(100, Number(limit) || 20));

    const overrideQuery = this.overrideRepository
      .createQueryBuilder('override')
      .leftJoinAndSelect('override.store', 'store')
      .leftJoinAndSelect('override.actorUser', 'actorUser');

    if (storeId && !Number.isNaN(storeId)) {
      overrideQuery.andWhere('override.storeId = :storeId', { storeId });
    }

    if (orgCode) {
      overrideQuery.andWhere('store.organization_code = :orgCode', { orgCode });
    }

    const overrides = await overrideQuery.getMany();

    const outboxQuery = this.outboxRepository
      .createQueryBuilder('event')
      .leftJoinAndSelect('event.store', 'store')
      .where('event.type = :eventType', {
        eventType: EVENT_TYPE_STORE_STATE_CHANGED,
      })
      .orderBy('event.createdAt', 'DESC');

    if (storeId && !Number.isNaN(storeId)) {
      outboxQuery.andWhere('event.storeId = :storeId', { storeId });
    }

    if (orgCode) {
      outboxQuery.andWhere('store.organization_code = :orgCode', { orgCode });
    }

    const outboxRows = await outboxQuery.getMany();

    const outboxActorUserIds = outboxRows
      .map((row) => Number((row.payload as Record<string, any>)?.actor_user_id))
      .filter((id) => Number.isInteger(id) && id > 0);
    const overrideActorUserIds = overrides
      .map((row) => Number(row.actorUserId))
      .filter((id) => Number.isInteger(id) && id > 0);
    const actorUserIds = Array.from(new Set([...outboxActorUserIds, ...overrideActorUserIds]));

    const actorUsers =
      actorUserIds.length > 0
        ? await this.userRepository.find({
            where: { id: In(actorUserIds) },
          })
        : [];
    const actorNameById = new Map<number, string>(
      actorUsers.map((user) => [user.id, user.name?.trim() || 'NA']),
    );

    const outboxLogs = outboxRows.map((row) => {
      const payload = (row.payload || {}) as Record<string, any>;
      const toState = String(payload.to || '').toUpperCase();
      const overrideState: 'ONLINE' | 'OFFLINE' =
        toState === 'OPEN' ? 'ONLINE' : 'OFFLINE';
      const parsedActorUserId = Number(payload.actor_user_id);
      const actorUserId =
        Number.isInteger(parsedActorUserId) && parsedActorUserId > 0
          ? parsedActorUserId
          : null;
      const actorUserNameFromPayload =
        typeof payload.actor_user_name === 'string' ? payload.actor_user_name.trim() : '';

      return {
        source: 'STORE_OUTBOX_EVENT' as const,
        store_id: row.storeId,
        store_name: row.store?.name || 'NA',
        store_status: row.store?.status || 'NA',
        override_state: overrideState,
        reason_code: payload.reason_code ?? null,
        note: payload.note ?? null,
        ttl_seconds: 0,
        expires_at: payload.expires_at ?? '',
        created_at: payload.occurred_at ?? row.createdAt?.toISOString() ?? '',
        updated_at: row.createdAt?.toISOString() ?? '',
        actor_user_id: actorUserId,
        actor_user_name:
          actorUserNameFromPayload || (actorUserId ? actorNameById.get(actorUserId) || 'NA' : 'NA'),
      };
    });

    const overrideLogs = overrides.map((row) => ({
      source: 'STORE_STATUS_OVERRIDE' as const,
      store_id: row.storeId,
      store_name: row.store?.name || 'NA',
      store_status: row.store?.status || 'NA',
      override_state: row.state,
      reason_code: row.reason_code ?? null,
      note: row.note ?? null,
      ttl_seconds: row.ttl_seconds ?? 0,
      expires_at: row.expires_at?.toISOString() ?? '',
      created_at: row.createdAt?.toISOString() ?? '',
      updated_at: row.updatedAt?.toISOString() ?? '',
      actor_user_id: row.actorUserId ?? null,
      actor_user_name:
        row.actorUser?.name?.trim() ||
        (row.actorUserId ? actorNameById.get(row.actorUserId) || 'NA' : 'NA'),
    }));

    const combinedLogs = [...overrideLogs, ...outboxLogs].sort(
      (a, b) =>
        new Date(b.created_at || b.updated_at || 0).getTime() -
        new Date(a.created_at || a.updated_at || 0).getTime(),
    );
    const total = combinedLogs.length;
    const logs = combinedLogs.slice((safePage - 1) * safeLimit, safePage * safeLimit);

    return {
      logs,
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    };
  }

  private async queueStoreWebhook(
    storeId: number,
    endpoint: string,
    payload: Record<string, unknown>[],
    manager?: EntityManager,
  ): Promise<void> {
    const buyerBase = (process.env.TAZTY_BUYER_API_BASE_URL || '').trim();
    if (!buyerBase) {
      this.logger.warn(
        `TAZTY_BUYER_API_BASE_URL not configured. Skipping buyer webhook for store ${storeId}`,
      );
      return;
    }

    const path = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;

    if (this.outboundSyncQueueService.isEnabled()) {
      try {
        const referenceId = randomUUID();
        await this.outboundSyncQueueService.enqueueOutboundJob({
          type: OUTBOUND_JOB_TYPE_BUYER_STORE_WEBHOOK,
          referenceId,
          target: 'buyer',
          path,
          payload,
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
        });
        return;
      } catch (e) {
        this.logger.error(
          `Outbound store webhook enqueue failed, falling back to store_webhook_outbox: ${(e as Error).message}`,
        );
      }
    }

    const repository = manager
      ? manager.getRepository(StoreWebhookOutbox)
      : this.webhookOutboxRepository;

    const entry = repository.create({
      storeId,
      endpoint,
      payload,
      status: 'PENDING' as StoreWebhookStatus,
      scheduledAt: new Date(),
      attemptCount: 0,
    });

    await repository.save(entry);
  }

  /**
   * Queue store status update for asynchronous processing
   */
  async pushStoreStatusToBuyer(
    storeId: number,
    buyerStatus: boolean,
    message?: string | null,
  ): Promise<void> {
    const payload = [
      {
        store_id: storeId.toString(),
        status: buyerStatus,
        ...(message && { message }),
      },
    ];

    await this.queueStoreWebhook(storeId, '/buyer/webhook/store-status', payload);
  }

  private buildStoreTimingStatusPayload(
    storeId: number,
    effectiveStatus: EffectiveStatus,
    closeStartDateTime?: Date | null,
    closeEndDateTime?: Date | null,
    message?: string | null,
  ): Record<string, unknown> {
    const payload: Record<string, unknown> = {
      store_id: storeId.toString(),
    };

    if (effectiveStatus === 'OPEN') {
      payload.status = 'open';
    } else {
      payload.status = 'closed';

      if (closeStartDateTime) {
        payload.close_start_datetime = closeStartDateTime.toISOString();
      }

      if (closeEndDateTime) {
        payload.close_end_datetime = closeEndDateTime.toISOString();
      }
    }

    if (message) {
      payload.message = message;
    }

    return payload;
  }

  async queueStoreTimingStatusToBuyer(
    manager: EntityManager,
    storeId: number,
    effectiveStatus: EffectiveStatus,
    closeStartDateTime?: Date | null,
    closeEndDateTime?: Date | null,
    message?: string | null,
  ): Promise<void> {
    const payload = [
      this.buildStoreTimingStatusPayload(
        storeId,
        effectiveStatus,
        closeStartDateTime,
        closeEndDateTime,
        message,
      ),
    ];

    await this.queueStoreWebhook(
      storeId,
      '/buyer/webhook/store-timing-status',
      payload,
      manager,
    );
  }

  /**
   * Recompute and project state for a store
   */
  async recomputeAndProject(storeId: number, at: Date): Promise<void> {
    // Use worker connection pool instead of API pool to prevent connection exhaustion
    const queryRunner = this.workerDataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const override = await queryRunner.manager.findOne(StoreStatusOverride, {
        where: { storeId },
      });

      let activeOverride: { state: OverrideState; expiresAt: Date; createdAt?: Date } | null = null;
      if (override && override.expires_at > at) {
        activeOverride = {
          state: override.state as OverrideState,
          expiresAt: override.expires_at,
          createdAt: override.createdAt,
        };
      }

      // Optimize: Only load status field to avoid loading productCategories (eager relation)
      // productCategories was causing 5-6 second queries due to nested eager relations
      const store = await queryRunner.manager
        .createQueryBuilder(Store, 'store')
        .select(['store.id', 'store.status'])
        .where('store.id = :storeId', { storeId })
        .getOne();

      if (!store) {
        await queryRunner.rollbackTransaction();
        throw new NotFoundException(`Store with ID ${storeId} not found`);
      }

      const previousState = await queryRunner.manager.findOne(StoreOperationalState, {
        where: { storeId },
      });

      if (store.status === 'pending' || store.status === 'inactive') {
        await queryRunner.manager.save(StoreOperationalState, {
          storeId,
          effective_status: 'CLOSED',
        next_change_at: null,
        computedAt: at,
        });
        
        await queryRunner.commitTransaction();
        return;
      }
      
      // Use cached store status instead of reloading
      // isScheduleOpenNow will load Store with timing/availableDays/holidays (needed for schedule check)
      // but it uses the API pool - consider optimizing later if needed
      const scheduleOpen = await this.isScheduleOpenNow(storeId, at);
      this.logger.debug(
        `Recomputing store ${storeId} at ${at.toISOString()}: override=${activeOverride?.state || 'none'}, expiresAt=${activeOverride?.expiresAt?.toISOString() || 'none'}, scheduleOpen=${scheduleOpen}`,
      );
      const effective = this.computeEffectiveStatus(at, scheduleOpen, activeOverride, store.status);
      this.logger.debug(`Computed effective status: ${effective}`);
      const nextScheduleBoundary = await this.calculateNextScheduleBoundary(storeId, at);
      const nextChangeAt = this.calcNextChangeAt(
        nextScheduleBoundary,
        activeOverride?.expiresAt || null,
      );

      await queryRunner.manager.save(StoreOperationalState, {
        storeId,
        effective_status: effective,
        next_change_at: nextChangeAt,
        computedAt: at,
      });

      if (!previousState || previousState.effective_status !== effective) {
        await queryRunner.manager.save(StoreOutboxEvent, {
          storeId,
          type: EVENT_TYPE_STORE_STATE_CHANGED,
          payload: {
            store_id: storeId,
            from: previousState?.effective_status || null,
            to: effective,
            reason_code: activeOverride?.state === 'OFFLINE' ? override?.reason_code || null : null,
            expires_at: activeOverride?.expiresAt?.toISOString() || null,
            occurred_at: at.toISOString(),
          },
          processedAt: null,
        });

        const buyerMessage = override?.note || null;

        if (effective === 'OPEN') {
          await this.queueStoreTimingStatusToBuyer(
            queryRunner.manager,
            storeId,
            effective,
            null,
            nextChangeAt,
            buyerMessage,
          );
        } else if (effective === 'TEMP_CLOSED' && activeOverride) {
          await this.queueStoreTimingStatusToBuyer(
            queryRunner.manager,
            storeId,
            effective,
            activeOverride.createdAt || at,
            activeOverride.expiresAt,
            buyerMessage,
          );
        } else {
          await this.queueStoreTimingStatusToBuyer(
            queryRunner.manager,
            storeId,
            effective,
            null,
            nextChangeAt,
            buyerMessage,
          );
        }

        this.logger.log(
          `State recomputed for store ${storeId}: ${previousState?.effective_status || 'NONE'} -> ${effective}`,
        );
      }

      await queryRunner.commitTransaction();
    } catch (error) {
      await queryRunner.rollbackTransaction();
      this.logger.error(`Failed to recompute state for store ${storeId}: ${error.message}`, error.stack);
      throw error;
    } finally {
      await queryRunner.release();
    }
  }
}

