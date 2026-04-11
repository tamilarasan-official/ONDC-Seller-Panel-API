import {
  BadRequestException,
  ConflictException,
  forwardRef,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ShiprocketApiService } from './shiprocket-api.service';
import type {
  ShiprocketServiceabilityResponse,
  ShiprocketAddPickupResponse,
  ShiprocketAssignAwbResponse,
  ShiprocketCancelOrderResponse,
  ShiprocketCreateOrderPayload,
  ShiprocketCreateOrderResponse,
} from './interfaces/shiprocket-api.interface';
import type { ShiprocketServiceabilityQueryDto } from './dto/serviceability-query.dto';
import type { ShiprocketAddPickupDto } from './dto/add-pickup.dto';
import { Invoice } from 'src/invoices/entities/invoice.entity';
import { InvoicesService } from 'src/invoices/invoices.service';
import { ResponseDto } from 'src/shared/response.dto';
import { Store } from 'src/stores/entities/store.entity';
import { StoreShiprocketPickup } from 'src/stores/entities/store-shiprocket-pickup.entity';

const DELIVERY_TYPE_HYPERLOCAL = 1;

@Injectable()
export class ShiprocketService {
  private readonly logger = new Logger(ShiprocketService.name);

  constructor(
    private readonly api: ShiprocketApiService,
    private readonly configService: ConfigService,
    @InjectRepository(Invoice)
    private readonly invoiceRepository: Repository<Invoice>,
    @InjectRepository(Store)
    private readonly storeRepository: Repository<Store>,
    @InjectRepository(StoreShiprocketPickup)
    private readonly storeShiprocketPickupRepository: Repository<StoreShiprocketPickup>,
    @Inject(forwardRef(() => InvoicesService))
    private readonly invoiceService: InvoicesService,
  ) { }

  /** Hyperlocal delivery_type id (from config/constants DELIVERY_TYPES) */
  static isHyperlocalDelivery(deliveryType: number): boolean {
    return deliveryType === DELIVERY_TYPE_HYPERLOCAL;
  }

  /**
   * Check hyperlocal serviceability between pickup and delivery (lat/long required).
   * GET /courier/serviceability?delivery_postcode=...&pickup_postcode=...&is_new_hyperlocal=1&lat_from=...&long_from=...&lat_to=...&long_to=...
   */
  async checkServiceability(
    query: ShiprocketServiceabilityQueryDto,
  ): Promise<ShiprocketServiceabilityResponse> {
    const params: Record<string, string | number> = {
      is_new_hyperlocal: 1,
      pickup_postcode: query.pickup_postcode,
      delivery_postcode: query.delivery_postcode,
      lat_from: query.lat_from,
      long_from: query.long_from,
      lat_to: query.lat_to,
      long_to: query.long_to,
    };

    if (query.mode_of_transport != null) {
      params.mode_of_transport = query.mode_of_transport;
    }
    const search = new URLSearchParams(
      Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])),
    );
    const path = `courier/serviceability?${search.toString()}`;
    try {
      return await this.api.get<ShiprocketServiceabilityResponse>(path);
    } catch (err: any) {
      const msg = err?.message || '';
      if (msg.includes('Shiprocket: Required field missing')) {
        throw new BadRequestException(
          'Shiprocket serviceability validation failed: Required field missing (check pickup/delivery coordinates or order_id as per Shiprocket API).',
        );
      }
      throw err;
    }
  }

  /**
   * Register pickup for a store by storeId. Loads store address, checks if already registered, calls addPickup and saves StoreShiprocketPickup.
   * @throws ConflictException if pickup is already added for the store
   * @throws NotFoundException if store or store address not found
   */
  async registerPickupForStore(
    storeId: number,
  ): Promise<ShiprocketAddPickupResponse & { store_id: number; shiprocket_pickup_code: string }> {
    const existing = await this.storeShiprocketPickupRepository.findOne({
      where: { storeId },
    });
    if (existing) {
      throw new ConflictException('Pickup address already added for this store.');
    }

    const store = await this.storeRepository.findOne({
      where: { id: storeId },
      relations: ['address'],
    });
    if (!store) {
      throw new NotFoundException(`Store with id ${storeId} not found.`);
    }
    const storeAddress = store.address;
    if (!storeAddress) {
      throw new NotFoundException(`Store address not found for store id ${storeId}.`);
    }

    const fullAddress = `${storeAddress.address1}, ${storeAddress.address2}, ${storeAddress.address3}`.trim();
    const dto: ShiprocketAddPickupDto = {
      pickup_location: store.name,
      name: store.name,
      email: storeAddress.email,
      phone: storeAddress.phone_number,
      address: fullAddress,
      city: storeAddress.city,
      state: storeAddress.state,
      country: storeAddress.country,
      pin_code: storeAddress.pincode,
      lat: Number(storeAddress.latitude) || 0,
      long: Number(storeAddress.longitude) || 0,
      is_hyperlocal: 1,
    };

    const addRes = await this.addPickup(dto);
    const pickup = this.storeShiprocketPickupRepository.create({
      storeId: store.id,
      shiprocketPickupId: addRes.pickup_id,
      shiprocketPickupCode: addRes.address.pickup_code,
      shiprocketCompanyId: addRes.address.company_id,
    });
    await this.storeShiprocketPickupRepository.save(pickup);

    return {
      ...addRes,
      store_id: storeId,
      shiprocket_pickup_code: addRes.address.pickup_code,
    };
  }

  /**
   * Add a pickup location (store/warehouse) for hyperlocal. POST /settings/company/addpickup
   */
  async addPickup(dto: ShiprocketAddPickupDto): Promise<ShiprocketAddPickupResponse> {
    const body = {
      pickup_location: dto.pickup_location,
      name: dto.name,
      email: dto.email,
      phone: dto.phone,
      address: dto.address,
      address_2: dto.address_2 ?? '',
      city: dto.city,
      state: dto.state,
      country: dto.country,
      pin_code: dto.pin_code,
      lat: String(dto.lat),
      long: String(dto.long),
      is_hyperlocal: dto.is_hyperlocal ?? 1,
    };
    return this.api.post<ShiprocketAddPickupResponse>('settings/company/addpickup', body);
  }

  /**
   * Create order (adhoc) for hyperlocal. POST /orders/create/adhoc
   */
  async createOrder(
    payload: ShiprocketCreateOrderPayload,
  ): Promise<ShiprocketCreateOrderResponse> {
    const body = {
      ...payload,
    };
    const createRes = await this.api.post<ShiprocketCreateOrderResponse>('orders/create/adhoc', body);
    this.logger.log(`Shiprocket create shipment payload: ${JSON.stringify(createRes)}`);
    if (createRes.status_code === 1) {
      const awbPayload = { shipment_id: String(createRes.shipment_id) };
      const assignRes = await this.assignAwb(awbPayload);
      console.log("Assignment Response : ", assignRes);
    }
    return createRes;
  }

  /**
   * Assign AWB to a shipment. POST /courier/assign/awb
   * For hyperlocal, do not pass courier_id.
   */
  async assignAwb(params: {
    shipment_id: string; // Shiprocket shipment ID
    future_pickup_scheduled?: string; // YYYY-MM-DD HH:MM max of next 48 hours
    vehicle_type?: number; // 2: 2-Wheeler, 3: 3-Wheeler, 4: 4-Wheeler
  }): Promise<ShiprocketAssignAwbResponse> {
    const body: Record<string, unknown> = { shipment_id: params.shipment_id };
    if (params.future_pickup_scheduled) {
      body.future_pickup_scheduled = params.future_pickup_scheduled;
    }
    if (params.vehicle_type != null) {
      body.vehicle_type = params.vehicle_type;
    }
    this.logger.log(`Shiprocket assign AWB payload: ${JSON.stringify(body)}`);
    const assignRes = await this.api.post<ShiprocketAssignAwbResponse>('courier/assign/awb', body);
    this.logger.log(`Shiprocket assign AWB response: ${JSON.stringify(assignRes)}`);
    return assignRes;
  }

  /**
   * Cancel order(s) by Shiprocket order IDs or AWB codes. POST /orders/cancel
   */
  async cancelOrder(params: {
    ids?: number[];
    awb_codes?: string[];
    reason?: string;
  }): Promise<ShiprocketCancelOrderResponse> {
    const body: Record<string, unknown> = {};
    if (params.ids?.length) body.ids = params.ids;
    if (params.awb_codes?.length) body.awb_codes = params.awb_codes;
    if (params.reason) body.reason = params.reason;
    this.logger.log(`Shiprocket cancel order payload: ${JSON.stringify(body)}`);
    const cancelRes = await this.api.post<ShiprocketCancelOrderResponse>('orders/cancel', body);
    this.logger.log(`Shiprocket cancel order response: ${JSON.stringify(cancelRes)}`);
    return cancelRes;
  }

  /**
   * Get specific Shiprocket order details by order_id. GET /orders/show/{id}
   */
  async getOrderDetails(orderId: number): Promise<unknown> {
    try {
      return await this.api.get<unknown>(`orders/show/${orderId}`);
    } catch (err: any) {
      const message: string = err?.message || '';
      // ShiprocketApiService wraps errors as: "Shiprocket: <message>"
      if (message.includes('Shiprocket: record not found')) {
        throw new NotFoundException('Shiprocket order not found');
      }
      this.logger.error(
        `Failed to fetch Shiprocket order details for id=${orderId}: ${message}`,
      );
      throw err;
    }
  }

  /**
   * Delivery tracking webhook. Verify x-api-key; find invoice by delivery_reference_id; update status and agent_details; return 200.
   * URL must not contain shiprocket/kartrocket/sr – use route mounted at shprkt-orders/webhook (ShiprocketWebhookController).
   */
  async deliveryTrackingWebhook(
    xApiKey: string,
    body: any,
  ): Promise<ResponseDto<unknown>> {
    const secret = this.configService.get<string>('SHIPROCKET_WEBHOOK_SECRET');
    if (!secret || xApiKey !== secret) {
      this.logger.warn('Shiprocket webhook: invalid or missing x-api-key');
      return new ResponseDto(false, 'Unauthorized', 401);
    }
    try {
      const orderIdRef =
        body.order_id != null ? String(body.order_id) : body.shipment_id;
      if (!orderIdRef) {
        this.logger.warn('Shiprocket webhook: missing order_id and shipment_id');
        return new ResponseDto(false, 'Missing order reference', 400);
      }

      const invoice = await this.invoiceRepository.findOne({
        where: { type: 'bill', delivery_reference_id: orderIdRef },
        relations: ['order'],
      });
      if (!invoice) {
        this.logger.log(
          `Shiprocket webhook: no invoice found for delivery_reference_id=${orderIdRef}`,
        );
        return new ResponseDto(true, 'OK', 200);
      }

      const rawStatus = (body.current_status ?? body.status ?? '')
        .toString()
        .trim();
      const normalizedKey = rawStatus.toUpperCase().replace(/\s+/g, '_');
      const statusMapping: Record<string, string> = {
        NEW: 'packed',
        RIDER_ASSIGNED: 'agent-assigned',
        OUT_FOR_PICKUP: 'agent-enroute-restaurant',
        RIDER_REACHED_PICKUP: 'agent-arrived-restaurant',
        PICKED_UP: 'picked',
        OUT_FOR_DELIVERY: 'out-for-delivery',
        DELIVERED: 'delivered',
        CANCELED: 'cancelled',
        CANCELLED: 'cancelled',
      };
      const mappedStatus = statusMapping[normalizedKey];

      const riderData = body.rider_data ?? {};
      const agentDetails = invoice.agent_details
        ? { ...invoice.agent_details }
        : {};
      if (riderData.name) (agentDetails as any).name = riderData.name;
      if (riderData.phone) (agentDetails as any).phone = riderData.phone;
      if (riderData.vehicle_number)
        (agentDetails as any).vehicle_number = riderData.vehicle_number;
      if (body.estimated_delivery_time)
        (agentDetails as any).eta = body.estimated_delivery_time;

      invoice.agent_details = agentDetails;
      if (mappedStatus) {
        const updated = await this.invoiceService.updateInvoiceStatus(
          invoice.id,
          { status: mappedStatus },
        );
        if (updated.success) {
          invoice.status = mappedStatus;
        }
      }
      await this.invoiceRepository.save(invoice);
      this.logger.log(
        `Shiprocket webhook: updated invoice ${invoice.id}, rawStatus=${rawStatus}, mappedStatus=${mappedStatus ?? 'none'}`,
      );
      return new ResponseDto(true, 'OK', 200);
    } catch (err: any) {
      this.logger.error(
        `Shiprocket webhook error: ${err?.message}`,
        err?.stack,
      );
      return new ResponseDto(
        false,
        err?.message || 'Internal error',
        500,
      );
    }
  }
}

