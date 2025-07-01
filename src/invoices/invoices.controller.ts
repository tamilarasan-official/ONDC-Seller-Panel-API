import { Controller, Get, Post, Body, Patch, Param, Delete, Query } from '@nestjs/common';
import { InvoicesService } from './invoices.service';
import { GenerateInvoiceDto } from 'src/orders/dto/generate-invoice.dto';
import { UpdateInvoiceStatusDto } from './dto/update-invoice-status.dto';
import { CreateLogisticDto, CreateShipmentDimensionsDto } from './dto/create-invoice.dto';

@Controller('invoices')
export class InvoicesController {
  constructor(private readonly invoicesService: InvoicesService) { }

  @Post('generate')
  generate(@Body() generateInvoiceDto: GenerateInvoiceDto) {
    return this.invoicesService.generate(generateInvoiceDto);
  }

  @Post('calculate-rate')
  calculateRate(@Body() createLogisticDto: CreateLogisticDto) {
    return this.invoicesService.calculateRate(createLogisticDto);
  }

  @Post('create-shipment')
  async createShipment(@Body()
  createShipmentDimensionsDto: CreateShipmentDimensionsDto
  ) {
    return this.invoicesService.createShipment(createShipmentDimensionsDto);
  }

  @Get(':invoiceid/packing-label')
  async getTrackingDetails(@Param('invoiceid') invoiceId: number) {
    return this.invoicesService.getTrackingDetails(invoiceId);
  }

  @Post(':invoiceid/cancel-shipment')
  async cancelShipment(@Param('invoiceid') invoiceId: number) {
    return this.invoicesService.createCancelShipment(invoiceId);
  }

  @Get()
  findAll(@Query('page') page: number = 1, @Query('limit') limit: number = 10, @Query('type') type: string = 'bill', @Query('store_id') store_id: number) {
    return this.invoicesService.findAll(page, limit, type, store_id);
  }

  @Get(':id')
  findOne(@Param('id') id: number) {
    return this.invoicesService.findOne(+id);
  }

  @Patch(':id')
  updateStatus(@Param('id') id: number, @Body() updateInvoiceStatusDto: UpdateInvoiceStatusDto) {
    return this.invoicesService.updateStatus(+id, updateInvoiceStatusDto);
  }

}
