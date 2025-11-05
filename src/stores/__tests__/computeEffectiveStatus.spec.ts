import { StoreStateService } from '../store-state.service';
import { EffectiveStatus, OverrideState } from '../constants/store-state.constants';

describe('StoreStateService - computeEffectiveStatus', () => {
  let service: StoreStateService;

  beforeEach(() => {
    // Create a minimal service instance for testing
    // In a real implementation, you'd use a test module with mocked dependencies
    service = new StoreStateService(null as any, null as any, null as any, null as any, null as any, null as any, null as any, null as any);
  });

  describe('computeEffectiveStatus', () => {
    it('should return CLOSED when store status is pending', () => {
      const now = new Date();
      const scheduleOpen = true;
      const override = null;
      const storeStatus = 'pending';

      const result = service.computeEffectiveStatus(now, scheduleOpen, override, storeStatus);

      expect(result).toBe<EffectiveStatus>('CLOSED');
    });

    it('should return CLOSED when store status is inactive', () => {
      const now = new Date();
      const scheduleOpen = true;
      const override = null;
      const storeStatus = 'inactive';

      const result = service.computeEffectiveStatus(now, scheduleOpen, override, storeStatus);

      expect(result).toBe<EffectiveStatus>('CLOSED');
    });

    it('should return OPEN when schedule is open and no override and store is active', () => {
      const now = new Date();
      const scheduleOpen = true;
      const override = null;
      const storeStatus = 'active';

      const result = service.computeEffectiveStatus(now, scheduleOpen, override, storeStatus);

      expect(result).toBe<EffectiveStatus>('OPEN');
    });

    it('should return CLOSED_BY_SCHEDULE when schedule is closed and no override and store is active', () => {
      const now = new Date();
      const scheduleOpen = false;
      const override = null;
      const storeStatus = 'active';

      const result = service.computeEffectiveStatus(now, scheduleOpen, override, storeStatus);

      expect(result).toBe<EffectiveStatus>('CLOSED_BY_SCHEDULE');
    });

    it('should return TEMP_CLOSED when OFFLINE override is active (not expired) and store is active', () => {
      const now = new Date();
      const scheduleOpen = true; // Even if schedule is open, override takes precedence
      const override = {
        state: 'OFFLINE' as OverrideState,
        expiresAt: new Date(now.getTime() + 3600000), // 1 hour from now
      };
      const storeStatus = 'active';

      const result = service.computeEffectiveStatus(now, scheduleOpen, override, storeStatus);

      expect(result).toBe<EffectiveStatus>('TEMP_CLOSED');
    });

    it('should follow schedule when OFFLINE override is expired and store is active', () => {
      const now = new Date();
      const scheduleOpen = true;
      const override = {
        state: 'OFFLINE' as OverrideState,
        expiresAt: new Date(now.getTime() - 3600000), // 1 hour ago (expired)
      };
      const storeStatus = 'active';

      const result = service.computeEffectiveStatus(now, scheduleOpen, override, storeStatus);

      expect(result).toBe<EffectiveStatus>('OPEN');
    });

    it('should return CLOSED_BY_SCHEDULE when OFFLINE override is expired and schedule is closed and store is active', () => {
      const now = new Date();
      const scheduleOpen = false;
      const override = {
        state: 'OFFLINE' as OverrideState,
        expiresAt: new Date(now.getTime() - 3600000), // 1 hour ago (expired)
      };
      const storeStatus = 'active';

      const result = service.computeEffectiveStatus(now, scheduleOpen, override, storeStatus);

      expect(result).toBe<EffectiveStatus>('CLOSED_BY_SCHEDULE');
    });

    it('should return TEMP_CLOSED even when schedule is closed if override is active and store is active', () => {
      const now = new Date();
      const scheduleOpen = false;
      const override = {
        state: 'OFFLINE' as OverrideState,
        expiresAt: new Date(now.getTime() + 3600000), // 1 hour from now
      };
      const storeStatus = 'active';

      const result = service.computeEffectiveStatus(now, scheduleOpen, override, storeStatus);

      expect(result).toBe<EffectiveStatus>('TEMP_CLOSED');
    });
  });

  describe('calcNextChangeAt', () => {
    it('should return null when both inputs are null', () => {
      const result = service.calcNextChangeAt(null, null);
      expect(result).toBeNull();
    });

    it('should return schedule boundary when override expiresAt is null', () => {
      const scheduleBoundary = new Date('2024-01-01T12:00:00Z');
      const result = service.calcNextChangeAt(scheduleBoundary, null);
      expect(result).toEqual(scheduleBoundary);
    });

    it('should return override expiresAt when schedule boundary is null', () => {
      const expiresAt = new Date('2024-01-01T13:00:00Z');
      const result = service.calcNextChangeAt(null, expiresAt);
      expect(result).toEqual(expiresAt);
    });

    it('should return minimum of schedule boundary and override expiresAt', () => {
      const scheduleBoundary = new Date('2024-01-01T14:00:00Z');
      const expiresAt = new Date('2024-01-01T13:00:00Z');
      const result = service.calcNextChangeAt(scheduleBoundary, expiresAt);
      expect(result).toEqual(expiresAt); // Earlier date
    });

    it('should return schedule boundary when it is earlier than override expiresAt', () => {
      const scheduleBoundary = new Date('2024-01-01T12:00:00Z');
      const expiresAt = new Date('2024-01-01T13:00:00Z');
      const result = service.calcNextChangeAt(scheduleBoundary, expiresAt);
      expect(result).toEqual(scheduleBoundary); // Earlier date
    });
  });
});

