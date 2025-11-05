import {
  Controller,
  Put,
  Delete,
  Get,
  Param,
  Body,
  HttpCode,
  HttpStatus,
  BadRequestException,
  UseGuards,
  Req,
} from '@nestjs/common';
import { StoreStateService } from './store-state.service';
import { PutOverrideDto, OverrideResponseDto, StoreStateResponseDto } from './dto/put-override.dto';
import { ResponseDto } from 'src/shared/response.dto';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { Request } from 'express';

// Simple debounce cache (in-memory, should be replaced with Redis in production)
const debounceCache = new Map<string, { result: OverrideResponseDto; timestamp: number }>();
const DEBOUNCE_WINDOW_MS = 5000; // 5 seconds

@Controller('stores')
@UseGuards(JwtAuthGuard)
export class StoreStateController {
  constructor(private readonly storeStateService: StoreStateService) {}

  @Put(':storeId/override')
  async setOverride(
    @Param('storeId') storeId: string,
    @Body() dto: PutOverrideDto,
    @Req() req: Request,
  ): Promise<ResponseDto<OverrideResponseDto>> {
    const storeIdNum = parseInt(storeId, 10);
    if (isNaN(storeIdNum)) {
      throw new BadRequestException('Invalid store ID');
    }

    // Get actor user ID from JWT token (user is set by JwtAuthGuard)
    const actorUserId = (req as any).user?.id;
    if (!actorUserId) {
      throw new BadRequestException('User ID not found in token');
    }

    // Debounce check
    const cacheKey = `${storeIdNum}_${actorUserId}_${dto.state}`;
    const cached = debounceCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < DEBOUNCE_WINDOW_MS) {
      return new ResponseDto(
        true,
        'Override set successfully (debounced)',
        200,
        cached.result,
      );
    }

    const result = await this.storeStateService.setOverride(storeIdNum, dto, actorUserId);

    // Cache result
    debounceCache.set(cacheKey, {
      result,
      timestamp: Date.now(),
    });

    // Clean up old cache entries periodically (simple cleanup)
    if (debounceCache.size > 1000) {
      const now = Date.now();
      for (const [key, value] of debounceCache.entries()) {
        if (now - value.timestamp > DEBOUNCE_WINDOW_MS * 2) {
          debounceCache.delete(key);
        }
      }
    }

    return new ResponseDto(
      true,
      'Override set successfully',
      200,
      result,
    );
  }

  @Delete(':storeId/override')
  @HttpCode(HttpStatus.NO_CONTENT)
  async clearOverride(
    @Param('storeId') storeId: string,
    @Req() req: Request,
  ): Promise<void> {
    const storeIdNum = parseInt(storeId, 10);
    if (isNaN(storeIdNum)) {
      throw new BadRequestException('Invalid store ID');
    }

    // Get actor user ID from JWT token
    const actorUserId = (req as any).user?.id;
    if (!actorUserId) {
      throw new BadRequestException('User ID not found in token');
    }

    await this.storeStateService.clearOverride(storeIdNum, actorUserId);
  }

  @Get(':storeId/state')
  async getState(
    @Param('storeId') storeId: string,
  ): Promise<ResponseDto<StoreStateResponseDto>> {
    const storeIdNum = parseInt(storeId, 10);
    if (isNaN(storeIdNum)) {
      throw new BadRequestException('Invalid store ID');
    }

    const result = await this.storeStateService.getEffectiveState(storeIdNum);

    return new ResponseDto(
      true,
      'Store state retrieved successfully',
      200,
      result,
    );
  }
}

