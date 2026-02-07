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
  UseGuards,
  Req,
  Logger,
  ParseIntPipe,
} from '@nestjs/common';
import { SettlementsService } from './settlements.service';
import { CreateSettlementDto, CreateStoreSettlementDto, UpdateSettlementStatusDto } from './dto/create-settlement.dto';
import { UpdateSettlementDto } from './dto/update-settlement.dto';
import { createReadStream, existsSync } from 'fs';
import { Readable } from 'typeorm/platform/PlatformTools';
import { unlink } from 'fs/promises';
import * as path from 'path';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';

@Controller('settlements')
export class SettlementsController {
  private readonly logger = new Logger(SettlementsController.name);
  
  constructor(private readonly settlementsService: SettlementsService) { }

  // Specific routes should come before generic routes
  @Get('eligible-order-settlement')
  getEligibleOrders(@Query('store_id') store_id?: string) {
    const parsedStoreId = store_id ? Number(store_id) : undefined;
    return this.settlementsService.getEligibleOrdersForSettlement(parsedStoreId);
  }

  @Get('store-settlement')
  getStoreSettlements(
    @Query('store_id') store_id?: string,
    @Query('status') status?: string,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 10
  ) {
    const parsedStoreId = store_id ? Number(store_id) : undefined;
    return this.settlementsService.getStoreSettlements(parsedStoreId, status, page, limit);
  }

  @UseGuards(JwtAuthGuard)
  @Post('trigger-automatic-settlements')
  async triggerAutomaticSettlements(
    @Query('store_id') store_id?: string,
    @Req() req?: any,
  ) {
    const parsedStoreId = store_id ? Number(store_id) : undefined;
    return this.settlementsService.triggerAutomaticSettlements(parsedStoreId, req?.user);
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
    const fileStream = createReadStream(filePath);
    const monitoredStream = new Readable().wrap(fileStream);
    monitoredStream.on('close', async () => {
      try {
        await unlink(filePath);
        this.logger.log(`Deleted Excel file after download: ${filePath}`);
      } catch (err) {
        this.logger.error(`Failed to delete Excel file: ${filePath}`, err);
      }
    });
    return new StreamableFile(monitoredStream, {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      disposition: `attachment; filename="settlement-report-${id}.xlsx"`,
    });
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
