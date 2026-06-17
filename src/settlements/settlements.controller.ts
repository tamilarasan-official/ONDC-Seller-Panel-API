import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  StreamableFile,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  UseGuards,
  Req,
  Logger,
  ParseIntPipe,
  UseInterceptors,
  UploadedFile,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import { SettlementsService } from './settlements.service';
import { CreateSettlementDto, CreateStoreSettlementDto, UpdateSettlementStatusDto } from './dto/create-settlement.dto';
import { UpdateSettlementDto } from './dto/update-settlement.dto';
import { createReadStream, existsSync } from 'fs';
import { unlink } from 'fs/promises';
import { Readable } from 'typeorm/platform/PlatformTools';
import * as path from 'path';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';

@Controller('settlements')
export class SettlementsController {
  private readonly logger = new Logger(SettlementsController.name);
  
  constructor(
    private readonly settlementsService: SettlementsService,
    private readonly configService: ConfigService,
  ) { }

  // Helper method to check if user is Super Admin (RoleID 1)
  private isSuperAdmin(user: any): boolean {
    if (!user || !user.roles) return false;
    // Handle both formats: array of role IDs [1, 2, 3] or array of role objects [{id: 1, name: '...'}]
    return user.roles.some((role: any) => {
      // If role is a number (role ID)
      if (typeof role === 'number') {
        return role === 1;
      }
      // If role is an object with id/name properties
      return role.id === 1 || role.name === 'Super Admin';
    });
  }

  // Specific routes should come before generic routes
  @Get('eligible-order-settlement')
  getEligibleOrders(@Query('store_id') store_id?: string) {
    const parsedStoreId = store_id ? Number(store_id) : undefined;
    return this.settlementsService.getEligibleOrdersForSettlement(parsedStoreId);
  }

  @UseGuards(JwtAuthGuard)
  @Get('store-settlement')
  getStoreSettlements(
    @Query('store_id') store_id?: string,
    @Query('status') status?: string,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 10,
    @Query('include_voided') include_voided?: string,
    @Query('invoice_no') invoice_no?: string,
    @Req() req?: any,
  ) {
    // Multi-store settlements (no store_id) are Super Admin only
    if (!store_id && !this.isSuperAdmin(req.user)) {
      throw new ForbiddenException('Only Super Admins can view multi-store settlements');
    }
    const orgCode = (req.headers['org-code'] as string) || '';
    const parsedStoreId = store_id ? Number(store_id) : undefined;
    const includeVoided = include_voided === 'true' || include_voided === '1';
    return this.settlementsService.getStoreSettlements(
      parsedStoreId,
      status,
      page,
      limit,
      includeVoided,
      invoice_no,
      orgCode,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Post('store-settlement')
  storeSettlement(@Body() createStoreSettlementDto: CreateStoreSettlementDto, @Req() req,
  ) {
    return this.settlementsService.storeSettlementCreate(createStoreSettlementDto, req.user);
  }

  @UseGuards(JwtAuthGuard)
  @Patch('store-settlement/:id')
  updateStoreSettlement(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateStoreSettlementDto,
    @Req() req
  ) {
    return this.settlementsService.storeSettlementUpdate(id, dto, req.user);
  }

  @UseGuards(JwtAuthGuard)
  @Patch('store-settlement-status/:id')
  updateSettlementStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateSettlementStatusDto,
    @Req() req
  ) {
    return this.settlementsService.updateSettlementStatus(id, dto, req.user);
  }

  @UseGuards(JwtAuthGuard)
  @Post('store-settlement-invoice/:id')
  async generateInvoice(
    @Param('id', ParseIntPipe) id: number,
  ) {
    const filePath = await this.settlementsService.generateSettlementInvoice(id);

    if (!existsSync(filePath)) {
      throw new NotFoundException('Invoice not found');
    }

    // 2. Stream file
    const fileStream = createReadStream(filePath);

    // 3. Wrap stream to listen for close event (delete file after download)
    const monitoredStream = new Readable().wrap(fileStream);
    monitoredStream.on('close', async () => {
      try {
        await unlink(filePath);
        this.logger.log(`Deleted file after download: ${filePath}`);
      } catch (err) {
        this.logger.error(`Failed to delete file: ${filePath}`, err);
      }
    });

    // 4. Return file with headers
    return new StreamableFile(monitoredStream, {
      type: 'application/pdf',
      disposition: `attachment; filename="invoice-${path.basename(filePath)}"`,
    });
  }

  @UseGuards(JwtAuthGuard)
  @Post('store-settlement-excel/:id')
  async generateSettlementExcel(
    @Param('id', ParseIntPipe) id: number,
  ) {
    const filePath = await this.settlementsService.generateSettlementExcelReport(id);

    if (!existsSync(filePath)) {
      throw new NotFoundException('Excel report not found');
    }

    // Stream file
    const fileStream = createReadStream(filePath);

    // Wrap stream to listen for close event (delete file after download)
    const monitoredStream = new Readable().wrap(fileStream);
    monitoredStream.on('close', async () => {
      try {
        await unlink(filePath);
        this.logger.log(`Deleted Excel file after download: ${filePath}`);
      } catch (err) {
        this.logger.error(`Failed to delete Excel file: ${filePath}`, err);
      }
    });

    // Return file with headers
    return new StreamableFile(monitoredStream, {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      disposition: `attachment; filename="settlement-report-${id}.xlsx"`,
    });
  }

  @UseGuards(JwtAuthGuard)
  @Post('trigger-automatic-settlements')
  async triggerAutomaticSettlements(@Req() req) {
    // Check if manual API trigger is enabled
    const isManualApiEnabled = this.configService.get<string>('ENABLE_AUTO_SETTLEMENTS_MANUAL_API', 'true').toLowerCase() === 'true';
    
    if (!isManualApiEnabled) {
      throw new ForbiddenException('Manual trigger for automatic settlements is disabled. Enable via ENABLE_AUTO_SETTLEMENTS_MANUAL_API=true in .env');
    }
    
    // Only Super Admin can trigger automatic settlements
    if (!this.isSuperAdmin(req.user)) {
      throw new ForbiddenException('Only Super Admins can trigger automatic settlements');
    }
    
    this.logger.log('Manual trigger for automatic settlements requested');
    return this.settlementsService.createAutomaticSettlementsForAllStores(req.user);
  }

  @UseGuards(JwtAuthGuard)
  @Post('export-store-settlements-excel')
  async exportStoreSettlementsExcel(
    @Body() dto: { settlementIds?: number[] },
    @Req() req?: any,
  ) {
    // Only Super Admin can export multi-store settlements
    if (!this.isSuperAdmin(req.user)) {
      throw new ForbiddenException('Only Super Admins can export multi-store settlements');
    }
    
    const filePath = await this.settlementsService.generateStoreSettlementsExcelExport(dto.settlementIds);
    
    if (!existsSync(filePath)) {
      throw new NotFoundException('Export file not found');
    }

    const fileStream = createReadStream(filePath);
    const monitoredStream = new Readable().wrap(fileStream);
    monitoredStream.on('close', async () => {
      try {
        await unlink(filePath);
        this.logger.log(`Deleted export file: ${filePath}`);
      } catch (err) {
        this.logger.error(`Failed to delete file: ${filePath}`, err);
      }
    });

    const exportDate = new Date().toISOString().split('T')[0];
    return new StreamableFile(monitoredStream, {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      disposition: `attachment; filename="Tazty-Vendor-Pay-${exportDate}.xlsx"`,
    });
  }

  @UseGuards(JwtAuthGuard)
  @Post('bulk-settle-by-utr-sheet')
  @UseInterceptors(FileInterceptor('file'))
  async bulkSettleByUtrSheet(
    @UploadedFile() file: Express.Multer.File,
    @Req() req: any,
  ) {
    // Only Super Admin can bulk settle
    if (!this.isSuperAdmin(req.user)) {
      throw new ForbiddenException('Only Super Admins can bulk settle by UTR sheet');
    }

    if (!file) {
      throw new BadRequestException('No file uploaded');
    }

    try {
      const result = await this.settlementsService.bulkSettleByUtrSheet(file, req.user);
      return result;
    } catch (error) {
      this.logger.error('Error in bulk settle by UTR sheet:', error);
      throw error;
    }
  }

  // Generic routes come after specific routes
  @Post()
  create(@Body() createSettlementDto: CreateSettlementDto) {
    return this.settlementsService.create(createSettlementDto);
  }

  @Get()
  findAll(@Query('page') page: number = 1, @Query('limit') limit: number = 10) {
    return this.settlementsService.findAll(page, limit);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.settlementsService.findOne(+id);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() updateSettlementDto: UpdateSettlementDto,
  ) {
    return this.settlementsService.update(+id, updateSettlementDto);
  }

}