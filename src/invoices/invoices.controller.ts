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
  Header,
  UseGuards,
  Req,
} from '@nestjs/common';
import { InvoicesService } from './invoices.service';
import { GenerateInvoiceDto } from 'src/orders/dto/generate-invoice.dto';
import { UpdateInvoicePaymentDto, UpdateInvoiceStatusDto } from './dto/update-invoice-status.dto';
import {
  CreateLogisticDto,
  CreateShipmentDimensionsDto,
} from './dto/create-invoice.dto';
import { createReadStream, existsSync } from 'fs';
import { Readable } from 'typeorm/platform/PlatformTools';
import { promisify } from 'util';
import { ResponseDto } from 'src/shared/response.dto';
import { unlink } from 'fs/promises';
import * as path from 'path';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';

const unlinkAsync = promisify(unlink);

@Controller('invoices')
export class InvoicesController {
  constructor(private readonly invoicesService: InvoicesService) { }

  @Post('generate')
  @UseGuards(JwtAuthGuard)
  generate(@Body() generateInvoiceDto: GenerateInvoiceDto, @Req() req) {
    return this.invoicesService.generate(generateInvoiceDto, req.user);
  }

  @Post('calculate-rate')
  calculateRate(@Body() createLogisticDto: CreateLogisticDto) {
    return this.invoicesService.calculateRate(createLogisticDto);
  }

  @Post('create-shipment')
  async createShipment(
    @Body()
    createShipmentDimensionsDto: CreateShipmentDimensionsDto,
  ) {
    return this.invoicesService.createShipment(createShipmentDimensionsDto);
  }

  @Get(':invoiceid/packing-label')
  @Header('Content-Type', 'application/pdf')
  async getPackingLabel(
    @Param('invoiceid') invoiceId: number,
  ): Promise<StreamableFile> {
    const filePath = await this.invoicesService.getTrackingDetails(invoiceId);

    if (!existsSync(filePath)) {
      throw new NotFoundException('Packing label not found');
    }

    const fileStream = createReadStream(filePath);

    // Wrap stream to listen for 'close' event to delete the file
    const monitoredStream = new Readable().wrap(fileStream);
    monitoredStream.on('close', async () => {
      try {
        await unlinkAsync(filePath);
        console.log(`Deleted file: ${filePath}`);
      } catch (err) {
        console.error(`Failed to delete file: ${filePath}`, err);
      }
    });

    return new StreamableFile(monitoredStream, {
      type: 'application/pdf',
      disposition: `attachment; filename="${filePath.split('/').pop()}"`,
    });
  }

  @Post(':invoiceid/cancel-shipment')
  async cancelShipment(@Param('invoiceid') invoiceId: number) {
    return this.invoicesService.createCancelShipment(invoiceId);
  }

  @Get()
  findAll(
    @Query('page') page: number | string,
    @Query('limit') limit: number | string,
    @Query('type') type: string = 'bill',
    @Query('store_id') store_id: number | string,
    @Query('group') group: string,
    @Query('isPacked') isPacked: boolean | string,
    @Query() filters,
    @Req() req,
  ) {
    const orgCodeHeader = req.headers['org-code'];
    const orgCode = Array.isArray(orgCodeHeader)
      ? orgCodeHeader[0]
      : orgCodeHeader || '';
    const parsedPage =
      page === undefined || page === null || page === ''
        ? undefined
        : Number(page);
    const parsedLimit =
      limit === undefined || limit === null || limit === ''
        ? undefined
        : Number(limit);
    const parsedStoreId =
      store_id === undefined || store_id === null || store_id === ''
        ? undefined
        : Number(store_id);
    const parsedIsPacked =
      typeof isPacked === 'string'
        ? isPacked.toLowerCase() === 'true'
          ? true
          : isPacked.toLowerCase() === 'false'
            ? false
            : undefined
        : isPacked;
    return this.invoicesService.findAll(
      parsedPage,
      parsedLimit,
      filters,
      type,
      parsedStoreId,
      group,
      parsedIsPacked,
      orgCode,
    );
  }

  @Get(':id')
  findOne(@Param('id') id: number) {
    return this.invoicesService.findOneLightweight(+id);
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id')
  updateStatus(
    @Param('id') id: number,
    @Body() updateInvoiceStatusDto: UpdateInvoiceStatusDto,
    @Req() req,
  ) {
    return this.invoicesService.updateInvoiceStatus(+id, updateInvoiceStatusDto, req.user);
  }

  @Get('order/:orderid')
  async getInvoicesByOrderId(@Param('orderid') orderId: number, @Query('isOverall') isOverall?: boolean) {
    console.log('orderId: ', orderId);
    console.log('isOverall: ', isOverall);
    return this.invoicesService.findByOrderId(orderId, isOverall);
  }

  @Get('pdf/:invoiceid/download')
  async downloadInvoice(
    @Param('invoiceid') invoiceid: number,
  ) {
    console.log('invoiceId: ', invoiceid);
    // 1. Generate invoice PDF file
    const filePath = await this.invoicesService.generateInvoicePdfById(invoiceid);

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
        console.log(`Deleted file after download: ${filePath}`);
      } catch (err) {
        console.error(`Failed to delete file: ${filePath}`, err);
      }
    });

    // 4. Return file with headers
    return new StreamableFile(monitoredStream, {
      type: 'application/pdf',
      disposition: `attachment; filename="invoice-${path.basename(filePath)}"`,
    });
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id/payment-refund')
  updatePaymentDetails(
    @Param('id') id: number,
    @Body() dto: UpdateInvoicePaymentDto,
    @Req() req,
  ) {
    return this.invoicesService.updateRefundDetails(id, dto, req.user);
  }

}
