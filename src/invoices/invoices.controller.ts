import { Controller, Get, Post, Body, Patch, Param, Delete, Query } from '@nestjs/common';
import { InvoicesService } from './invoices.service';
import { GenerateInvoiceDto } from 'src/orders/dto/generate-invoice.dto';
import { UpdateInvoiceStatusDto } from './dto/update-invoice-status.dto';

@Controller('invoices')
export class InvoicesController {
  constructor(private readonly invoicesService: InvoicesService) {}

  @Post('generate')
  generate(@Body() generateInvoiceDto: GenerateInvoiceDto) {
    return this.invoicesService.generate(generateInvoiceDto);
  }

  @Get()
  findAll(@Query('page') page: number = 1, @Query('limit') limit: number = 10, @Query('type') type: string = 'bill') {
    return this.invoicesService.findAll(page, limit, type);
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
