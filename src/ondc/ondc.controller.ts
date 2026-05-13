import { Controller, Post, Body, HttpStatus, Get, Param, Query, Res, Req } from '@nestjs/common';
import { Response } from 'express';
import { OndcService } from './ondc.service';
import { StoreSearchDto, ProductSearchDto } from './dto/search.dto';
import { DeliveryChargesDto } from './dto/delivery.charges.dto';
import { TransactionSearchDto } from './dto/transaction.search.dto';
import { UpdateOrderCancelDto } from 'src/orders/dto/update-order.dto';
import { OrderReturnDto } from './dto/order-return.dto';

@Controller('ondc')
export class OndcController {
  constructor(private readonly ondcService: OndcService) { }

  @Post('stores')
  async fetchStores(@Body() storeSearchDto: StoreSearchDto) {
    return this.ondcService.fetchStores(storeSearchDto);
  }

  @Post('products')
  async fetchProducts(@Body() productSearchDto: ProductSearchDto) {
    return this.ondcService.fetchProducts(productSearchDto);
  }

  @Post('delivery_charges')
  async fetchDeliveryCharges(@Body() deliveryChargesDto: DeliveryChargesDto) {
    return this.ondcService.fetchDeliveryCharges(deliveryChargesDto);
  }

  @Get('transactions')
  async fetchTransactions(@Query() transactionSearchDto: TransactionSearchDto, @Req() req: Request,) {
    return this.ondcService.fetchTransactions(transactionSearchDto, false, req);
  }

  @Get('transactions/download')
  async downloadTransactions(@Query() transactionSearchDto: TransactionSearchDto, @Res() res: Response) {
    try {
      const result = await this.ondcService.fetchTransactions(transactionSearchDto, true);

      if (result.success && result.data && (result.data as any).csv) {
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', 'attachment; filename="transactions.csv"');
        return res.send((result.data as any).csv);
      }

      return res.status(400).json({ success: false, message: 'No CSV data available' });
    } catch (error) {
      return res.status(400).json({ success: false, message: error.message });
    }
  }

  @Get('order-details')
  async fetchOrderDetails(@Query() orderDetailsDto: any) {
    return this.ondcService.fetchOrderDetails(orderDetailsDto.id);
  }

  @Post('sync-store-to-buyer')
  async syncStoreToBuyer(@Body() syncStoreToBuyerDto: any) {
    return this.ondcService.syncStoreToTazty(syncStoreToBuyerDto.store_id);
  }

  @Post('order/cancel')
  async cancelInvoiceByOrder(
    @Body() dto: UpdateOrderCancelDto,
  ) {
    return this.ondcService.cancelOrder(dto);
  }

  @Post('order/return')
  async returnInvoiceByOrder(
    @Body() dto: OrderReturnDto,
  ) {
    return this.ondcService.returnInvoice(dto);
  }
}
