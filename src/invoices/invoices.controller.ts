import { Controller, Get, Post, Body, Patch, Param, Delete } from '@nestjs/common';
import { InvoicesService } from './invoices.service';
import { GenerateInvoiceDto } from 'src/orders/dto/generate-invoice.dto';

@Controller('invoices')
export class InvoicesController {
  constructor(private readonly invoicesService: InvoicesService) {}

  // @Post('generate')
  generate(@Body() generateInvoiceDto: GenerateInvoiceDto) {
    return this.invoicesService.generate(generateInvoiceDto);
  }

}
