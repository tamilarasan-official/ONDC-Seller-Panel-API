import { Body, Controller, Get, Post } from '@nestjs/common';
import { PrinterService } from './printer.service';
import { ResponseDto } from '../shared/response.dto';
import { IsNumber, IsOptional, IsString } from 'class-validator';

class TestPrinterDto {
  @IsString()
  printerId: string;
}

class PrintInvoiceDto {
  @IsNumber()
  invoiceId: number;

  @IsOptional()
  @IsNumber()
  copies?: number;

  @IsString()
  printerId: string;
}

@Controller('printers')
export class PrinterController {
  constructor(private readonly printerService: PrinterService) {}

  @Get()
  async listPrinters(): Promise<ResponseDto<any>> {
    return this.printerService.listPrinters();
  }

  @Post('test')
  async testPrint(@Body() body: TestPrinterDto): Promise<ResponseDto<any>> {
    if (!body.printerId || body.printerId.trim() === '') {
      return ResponseDto.errorResponse(
        'Printer not connected. Please select a printer from the printer settings.',
        400,
      );
    }
    return this.printerService.testPrint(body.printerId.trim());
  }

  @Post('print-invoice')
  async printInvoice(@Body() body: PrintInvoiceDto): Promise<ResponseDto<any>> {
    if (body.invoiceId == null || body.invoiceId === undefined) {
      return ResponseDto.errorResponse('invoiceId is required', 400);
    }
    if (!body.printerId || body.printerId.trim() === '') {
      return ResponseDto.errorResponse(
        'Printer not connected. Please select a printer from the printer settings.',
        400,
      );
    }
    const copies =
      typeof body.copies === 'number' && !isNaN(body.copies)
        ? body.copies
        : 1;
    return this.printerService.printInvoice(body.invoiceId, copies, body.printerId.trim());
  }
}

