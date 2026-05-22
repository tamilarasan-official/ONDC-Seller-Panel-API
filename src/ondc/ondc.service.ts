import {
  Injectable,
  BadRequestException,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Store } from 'src/stores/entities/store.entity';
import { Brackets, In, Repository } from 'typeorm';
import { ProductSearchDto, StoreSearchDto } from './dto/search.dto';
import {
  DAYS,
  DELIVERY_TYPES,
  DELIVERY_CHARGE_TYPE,
  DELIVERY_CHARGE_ACQUIRED_BY,
  DELIVERY_CHARGE_TYPES,
} from 'src/config/constants';
import { Product } from 'src/products/entities/product.entity';
import { DeliveryChargesDto } from './dto/delivery.charges.dto';
import { postToLogistics } from 'src/shared/utils/util';
import { ResponseDto } from 'src/shared/response.dto';
import { TransactionSearchDto } from './dto/transaction.search.dto';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { OndcTransactionLog } from './schemas/ondc-transaction-log.schema';
import { City } from './schemas/city.schema';
import { Parser as Json2csvParser } from 'json2csv';
import { Order } from 'src/orders/entities/order.entity';
import { Invoice } from 'src/invoices/entities/invoice.entity';
import { InvoiceItem } from 'src/invoices/entities/invoice-item.entity';
import { AuditLog } from 'src/audit-logs/entities/audit-log.entity';
import { DtoFactory } from 'src/shared/mappers/factory.util';
import axios from 'axios';
import { Agent as HttpsAgent } from 'https';
import { randomUUID } from 'crypto';
import { ShiprocketService } from 'src/shiprocket/shiprocket.service';
import { OutboundSyncQueueService } from 'src/outbound-sync/outbound-sync.queue.service';
import { OUTBOUND_JOB_TYPE_BUYER_CATALOG_REFRESH } from 'src/outbound-sync/outbound-sync.types';
import { ShiprocketServiceabilityQueryDto } from 'src/shiprocket/dto/serviceability-query.dto';
import { OndcOrderStatusUpdateMessage } from './dto/order-status-update.message.dto';
import { UpdateOrderCancelDto } from 'src/orders/dto/update-order.dto';
import { OrderCancelReason } from 'src/order-cancel-reasons/entities/order-cancel-reason.entity';
import { InvoicesService } from 'src/invoices/invoices.service';
import { OrderReturnDto } from './dto/order-return.dto';
import { ReturnInvoiceDto } from 'src/orders/dto/generate-invoice.dto';
import { SyncStoresDto } from './dto/sync.stores.dto';
import { fromZonedTime } from 'date-fns-tz';

const STORE_UPDATED_AT_DB_TIMEZONE = 'Asia/Kolkata';
const STORE_SEARCH_TIMEZONE = 'UTC';

@Injectable()
export class OndcService {
  private readonly logger = new Logger(OndcService.name);

  constructor(
    @InjectRepository(Store)
    private readonly storeRepository: Repository<Store>,

    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,

    @InjectRepository(Order)
    private readonly orderRepository: Repository<Order>,

    @InjectRepository(Invoice)
    private readonly invoiceRepository: Repository<Invoice>,

    @InjectRepository(InvoiceItem)
    private readonly invoiceItemRepository: Repository<InvoiceItem>,

    @InjectRepository(AuditLog)
    private readonly auditLogRepository: Repository<AuditLog>,

    @InjectModel(OndcTransactionLog.name)
    private ondcTransactionLogModel: Model<OndcTransactionLog>,

    @InjectModel(City.name)
    private cityModel: Model<City>,

    @InjectRepository(OrderCancelReason)
    private readonly orderCancelReasonRepository: Repository<OrderCancelReason>,

    private readonly shiprocketService: ShiprocketService,

    private readonly outboundSyncQueueService: OutboundSyncQueueService,

    private readonly invoiceService: InvoicesService,
  ) { }

  async fetchStores(storeSearchDto: StoreSearchDto) {
    const {
      city,
      id,
      pincode,
      domain,
      category,
      partner_code,
      last_updated_at,
      start_time,
      end_time,
    } = storeSearchDto;

    if (!id && !domain && !partner_code && !category) {
      throw new BadRequestException(
        'At least one of domain, category, partner_code, or id is required',
      );
    }

    const hasTimeFilter = Boolean(last_updated_at || start_time || end_time);

    if (start_time && end_time) {
      const startMs = fromZonedTime(
        start_time.replace(' ', 'T'),
        STORE_SEARCH_TIMEZONE,
      ).getTime();
      const endMs = fromZonedTime(
        end_time.replace(' ', 'T'),
        STORE_SEARCH_TIMEZONE,
      ).getTime();
      if (startMs > endMs) {
        throw new BadRequestException(
          'start_time must be before or equal to end_time',
        );
      }
    }

    if (!hasTimeFilter) {
      const hasPartnerWithCategory = Boolean(
        partner_code && (domain || category),
      );
      if (!city && !id && !hasPartnerWithCategory) {
        throw new BadRequestException('Either city or id is required');
      }
    }

    if (pincode && (!city || city.length === 0)) {
      throw new BadRequestException(
        'City is required when searching with pincode',
      );
    }

    const query = this.storeRepository
      .createQueryBuilder('store')
      .leftJoinAndSelect('store.address', 'address')
      .leftJoinAndSelect('store.category', 'category')
      .leftJoinAndSelect('store.config', 'config')
      .leftJoinAndSelect('config.zones', 'zones')
      .leftJoinAndSelect('zones.cities', 'cities')
      .leftJoinAndSelect('config.pincodes', 'pincodes')
      .leftJoinAndSelect('store.bankDetail', 'bankDetail')
      .leftJoinAndSelect('store.kycDocument', 'kycDocument')
      .leftJoinAndSelect('store.timing', 'timing')
      .leftJoinAndSelect('store.availableDays', 'availableDays')
      .leftJoinAndSelect('store.holidays', 'holidays')
      .leftJoinAndSelect('store.deliveryType', 'deliveryType')
      .leftJoinAndSelect('store.paymentMethod', 'paymentMethod')
      .leftJoinAndSelect('deliveryType.deliveryCharges', 'deliveryCharges')

      .where('store.status = :status', { status: 'active' })
      .andWhere('config.is_ondc_enabled = :ondc_enabled', {
        ondc_enabled: true,
      })

      .andWhere((qb) => {
        const subQuery = qb
          .subQuery()
          .select('COUNT(p.id)')
          .from('product', 'p')
          .where('p.storeId = store.id')
          .andWhere('p.status = :productStatus')
          .getQuery();
        return `${subQuery} > 0`;
      })
      .setParameter('productStatus', true);

    const categoryName = category ?? domain;
    if (categoryName) {
      query.andWhere('category.name = :categoryName', { categoryName });
    }

    if (partner_code) {
      query.andWhere('store.organization_code = :partner_code', {
        partner_code,
      });
    }

    if (city && city.length > 0) {
      if (pincode) {
        query.andWhere(
          'address.pincode = :pincode AND address.city IN (:...cities)',
          { pincode, cities: city },
        );
      } else {
        query.andWhere('address.city IN (:...cities)', { cities: city });
      }
    } else if (id && id.length > 0) {
      query.andWhere('store.id IN (:...ids)', { ids: id });
    }

    if (last_updated_at) {
      query.andWhere('store.updated_at > :last_updated_at', {
        last_updated_at,
      });
    }

    if (start_time && end_time) {
      const updatedInRangeSql = this.entityUpdatedInRangeSql('__alias__');
      query.andWhere(
        new Brackets((qb) => {
          qb.where(updatedInRangeSql.replaceAll('__alias__', 'store')).orWhere(
            `EXISTS (SELECT 1 FROM product p WHERE p."storeId" = store.id AND p.status = :productStatus AND ${updatedInRangeSql.replaceAll('__alias__', 'p')})`,
          );
        }),
        { start_time, end_time },
      );
    } else {
      if (start_time) {
        query.andWhere(
          `(store.updated_at AT TIME ZONE '${STORE_UPDATED_AT_DB_TIMEZONE}') >= (CAST(:start_time AS timestamp) AT TIME ZONE '${STORE_SEARCH_TIMEZONE}')`,
          { start_time },
        );
      }

      if (end_time) {
        query.andWhere(
          `(store.updated_at AT TIME ZONE '${STORE_UPDATED_AT_DB_TIMEZONE}') <= (CAST(:end_time AS timestamp) AT TIME ZONE '${STORE_SEARCH_TIMEZONE}')`,
          { end_time },
        );
      }
    }

    const stores = await query.getMany();

    const includeUpdatedProductIds = Boolean(start_time && end_time);
    const productIdsByStore = includeUpdatedProductIds
      ? await this.getUpdatedProductIdsByStore(
        stores.map((store) => store.id),
        start_time as string,
        end_time as string,
      )
      : null;

    return stores.map((store) => ({
      ...store,
      ...(productIdsByStore
        ? { product_ids: productIdsByStore.get(store.id) ?? [] }
        : {}),
      config: store.config && {
        ...store.config,
        delivery_type: DELIVERY_TYPES.find(
          (type) => type.id === store.config.delivery_type,
        )?.name as unknown as number,
        delivery_charge_type: DELIVERY_CHARGE_TYPE.find(
          (type) => type.id === store.config.delivery_charge_type,
        )?.name as unknown as number,
        delivery_charges_acquired_by: DELIVERY_CHARGE_ACQUIRED_BY.find(
          (type) => type.id === store.config.delivery_charges_acquired_by,
        )?.name as unknown as number,
        zones: store.config.zones && store.config.zones.map(zone => ({
          ...zone,
          cities: zone.cities && zone.cities.map(city => ({
            ...city
          }))
        }))
      },
      deliveryType: store.deliveryType && {
        ...store.deliveryType,
        delivery_charge_type: DELIVERY_CHARGE_TYPES.find(
          (type) => type.id === store.deliveryType.delivery_charge_type_id,
        )?.name as unknown as number,
      },
    }));
  }

  private entityUpdatedInRangeSql(alias: string): string {
    return `(${alias}.updated_at AT TIME ZONE '${STORE_UPDATED_AT_DB_TIMEZONE}') >= (CAST(:start_time AS timestamp) AT TIME ZONE '${STORE_SEARCH_TIMEZONE}')
      AND (${alias}.updated_at AT TIME ZONE '${STORE_UPDATED_AT_DB_TIMEZONE}') <= (CAST(:end_time AS timestamp) AT TIME ZONE '${STORE_SEARCH_TIMEZONE}')`;
  }

  private async getUpdatedProductIdsByStore(
    storeIds: number[],
    start_time: string,
    end_time: string,
  ): Promise<Map<number, string[]>> {
    const productIdsByStore = new Map<number, string[]>();
    if (storeIds.length === 0) {
      return productIdsByStore;
    }

    const rows = await this.productRepository
      .createQueryBuilder('product')
      .select('product.storeId', 'storeId')
      .addSelect('product.id', 'id')
      .where('product.storeId IN (:...storeIds)', { storeIds })
      .andWhere('product.status = :status', { status: true })
      .andWhere(this.entityUpdatedInRangeSql('product'), {
        start_time,
        end_time,
      })
      .orderBy('product.id', 'ASC')
      .getRawMany<{ storeId: string; id: string }>();

    for (const row of rows) {
      const storeId = Number(row.storeId);
      const productIds = productIdsByStore.get(storeId) ?? [];
      productIds.push(String(row.id));
      productIdsByStore.set(storeId, productIds);
    }

    return productIdsByStore;
  }

  async fetchProducts(productSearchDto: ProductSearchDto) {
    const { store_id, last_updated_at, product_ids } = productSearchDto;

    if (!store_id) {
      throw new BadRequestException('Store ID is required');
    }

    const query = this.productRepository
      .createQueryBuilder('product')
      .leftJoinAndSelect('product.tags', 'tags')
      .leftJoinAndSelect('product.category', 'product_category')
      .leftJoinAndSelect('product_category.category', 'parent_category')
      .leftJoinAndSelect('product.images', 'product_images')
      .leftJoinAndSelect('product.tags', 'product_tags')
      .leftJoinAndSelect('product.variants', 'product_variants')
      .leftJoinAndSelect(
        'product_variants.combinations',
        'product_variant_combinations',
      )
      .leftJoinAndSelect(
        'product_variant_combinations.variant',
        'product_variant_combinations_variant',
      )
      .leftJoinAndSelect(
        'product_variant_combinations.attribute',
        'product_variant_combinations_attribute',
      )
      .leftJoinAndSelect(
        'product.customization_categories',
        'customization_categories',
      )
      .leftJoinAndSelect(
        'customization_categories.addons',
        'customization_category_addons',
        'customization_category_addons.is_deleted = false',
      )
      .leftJoinAndSelect(
        'customization_category_addons.addon',
        'customization_addon_product',
      )
      .leftJoinAndSelect(
        'customization_categories.config',
        'customization_category_config',
      )
      .leftJoinAndSelect(
        'product.additional_information',
        'product_additional_information',
      )
      .leftJoinAndSelect(
        'product.productConfigTimings',
        'productConfigTimings',
      )
      .where('product.storeId = :store_id', { store_id })
      .andWhere('product.status = :status', { status: true });

    if (product_ids && product_ids.length > 0) {
      query.andWhere(
        new Brackets((qb) => {
          qb.where('product.fid IN (:...product_ids)', { product_ids }).orWhere(
            'product_variants.fid IN (:...product_ids)',
            { product_ids },
          );
        }),
      );
    }

    if (last_updated_at) {
      query.andWhere('product.updated_at > :last_updated_at', {
        last_updated_at,
      });
    }

    const products = await query.getMany();

    return products.map((product) => {
      product.category = {
        id: product.category.id,
        name: product.category.name,
        description: product.category.description,
        icon: product.category.icon,
        parent: product.category.category,
      } as any;

      if (product.variants) {
        product.variants = product.variants.map((variant) => {
          if (variant.combinations && variant.combinations.length > 0) {
            const sortedCombinations = [...variant.combinations].sort((a, b) =>
              a.attribute.name.localeCompare(b.attribute.name),
            );

            const variantValues = sortedCombinations.map(
              (combo) => combo.variant.name,
            );
            variant['formatted_name'] =
              `${product.name} - ${variantValues.join(' ')}`;
          }
          return variant;
        });
      }
      if (
        product.customization_categories &&
        product.customization_categories.length > 0
      ) {
        product.customization_categories = product.customization_categories.map(
          (category) => {
            return {
              ...category,
              addons: category.addons
                ? category.addons.map((addon) => ({
                  ...addon.addon,
                  fid: addon.fid,
                  is_default: addon.is_default,
                  is_deleted: addon.is_deleted,
                }))
                : [],
              config: category.config,
            };
          },
        ) as any;
      }

      // Remove product.addons from result - addons are only in customization_categories
      const { addons, ...productWithoutAddons } = product ?? {};
      return productWithoutAddons;
    });
  }

  async fetchDeliveryCharges(deliveryChargesDto: DeliveryChargesDto) {
    const { store_id, order_amount, delivery_address } = deliveryChargesDto;

    if (!store_id) {
      throw new BadRequestException('Store ID is required');
    }

    if (!order_amount || order_amount <= 0) {
      throw new BadRequestException('Order amount must be greater than zero');
    }

    if (!delivery_address || !delivery_address.pin_code) {
      throw new BadRequestException(
        'Delivery address with pin code is required',
      );
    }

    // TODO: Implement in future, to check the area is serviceable or not based on delivery type
    const query = this.storeRepository
      .createQueryBuilder('store')
      .leftJoinAndSelect('store.address', 'address')
      .leftJoinAndSelect('store.config', 'config')
      .where('store.id = :store_id', { store_id });

    const store = await query.getOne();

    if (!store) {
      throw new NotFoundException('Store not found');
    }

    if (store.status !== 'active') {
      throw new BadRequestException('Store is not active');
    }

    const pickupPincode = store.address.pincode;
    const dropPincode = delivery_address.pin_code;

    const pickupLat = Number(store.address.latitude);
    const pickupLong = Number(store.address.longitude);
    const dropLat = Number(delivery_address.latitude);
    const dropLong = Number(delivery_address.longitude);

    const params = {
      shippingDirection: 'FORWARD',
      pickupPincode,
      dropPincode,
      length: 0,
      width: 0,
      height: 0,
      weight: 1000, // default 1000 grams
      paymentType: 'Prepaid',
      invoiceAmount: order_amount,
    };

    const isHyperlocal =
      store.config?.delivery_type !== undefined &&
      ShiprocketService.isHyperlocalDelivery(Number(store.config.delivery_type));

    try {

      let deliveryCharge = 0;
      let rto_deliveryCharge = 0;
      if (isHyperlocal) {

        const serviceabilityQueryDto: ShiprocketServiceabilityQueryDto = {
          pickup_postcode: pickupPincode,
          delivery_postcode: dropPincode,
          lat_from: pickupLat,
          long_from: pickupLong,
          lat_to: dropLat,
          long_to: dropLong,
          mode_of_transport: 2,
        };

        const response = await this.shiprocketService.checkServiceability(serviceabilityQueryDto);
        if (response.status === true) {
          this.logger.log('Shiprocket serviceability response: ', JSON.stringify(response));
          const data = response.data;
          const rates = data.map((item: any) => item.rates);
          const rto_rates= data.map((item: any) => item.rto_rates);
          deliveryCharge = rates.reduce((acc: number, curr: number) => acc + curr, 0);
          rto_deliveryCharge = rto_rates.reduce((acc: number, curr: number) => acc + curr, 0);
        }
        else {
          return ResponseDto.successResponse(
            'Delivery charges fetched successfully',
            {
              amount: 30,
              rto_amount: 30,
            },
          );
        }

      }
      else {

        const response = await postToLogistics(
          'goswift/shipments/calculate-rate',
          params,
          false,
        );

        if (!response || response.success == false || !response.data) {
          // Return 30 as default if response is invalid
          return ResponseDto.successResponse(
            'Delivery charges fetched successfully',
            {
              amount: 30,
              rto_amount: 30,
            },
          );
        }

        deliveryCharge = response?.data?.total || 30;
        rto_deliveryCharge = response?.data?.rto_amount || 30;
      }

      return ResponseDto.successResponse(
        'Delivery charges fetched successfully',
        {
          amount: deliveryCharge,
          rto_amount: rto_deliveryCharge,
        },
      );
    } catch (error) {
      // Log error but return 30 as default instead of throwing
      console.error('Error fetching delivery charges:', error);
      return ResponseDto.successResponse(
        'Delivery charges fetched successfully',
        {
          amount: 30,
        },
      );
    }
  }

  async fetchTransactions(transactionSearchDto: TransactionSearchDto, download: boolean = false, req?: Request) {
    const { transaction_id, action, city, page, page_size, start_date, end_date } = transactionSearchDto;

    if (!transaction_id && !action && !city && !start_date && !end_date) {
      throw new BadRequestException('Either transaction_id or action or city or start_date or end_date is required');
    }

    if (!page || !page_size) {
      throw new BadRequestException('Page and page_size are required');
    }

    const iso_start_date = new Date(`${start_date}T00:00:00.000Z`).toISOString();
    const iso_end_date = new Date(`${end_date}T23:59:59.999Z`).toISOString();

    let query: any = {};
    if (transaction_id) query.transaction_id = transaction_id;
    if (action) query.action = action;
    if (city) {
      const cityData = await this.cityModel.findOne({ city: { $regex: new RegExp(city, 'i') } });
      if (cityData) {
        query['payload.context.city'] = `std:${cityData.std_code}`
      } else {
        return new ResponseDto(false, 'City not found', 404);
      }
    }

    if (start_date && end_date) query.createdAt = { $gte: iso_start_date, $lte: iso_end_date };
    if (start_date && !end_date) query.createdAt = { $gte: iso_start_date };
    if (!start_date && end_date) query.createdAt = { $lte: iso_end_date };

    const options: any = {
      page: page,
      limit: page_size,
      sort: { createdAt: -1 },
    };

    const log = await (this.ondcTransactionLogModel as any).paginate(query, options);
    if (!log.docs.length) {
      return new ResponseDto(false, 'Log not found', 404);
    }

    const pagination = {
      total: log.totalDocs,
      total_pages: log.totalPages,
      page_size: log.limit,
      current_page: log.page,
      prev_page: log.prevPage ? log.prevPage : null,
      // next_page_url: `${req?.protocol}://${req?.get('host')}${req?.originalUrl}?page=${log.page + 1}&page_size=${log.limit}`, // log.page + 1
      // prev_page_url: log.prevPage ? `${req?.protocol}://${req?.get('host')}${req?.originalUrl}?page=${log.page - 1}&page_size=${log.limit}` : ''  //log.page - 1,
    };


    const docs = log.docs.map((doc) => {
      return {
        transaction_id: doc.transaction_id,
        action: doc.action,
        buyer_id: doc.bap_id,
        city,
        status: doc.status,
        created_at: doc.createdAt,
        payload: doc.payload,
      };
    }) || [];

    if (docs.length === 0) {
      return new ResponseDto(false, 'No data found', 404);
    }

    if (download) {
      const fields = ['transaction_id', 'action', 'buyer_id', 'city', 'status', 'created_at', 'payload'];
      const headers = ['Transaction ID', 'Action', 'Buyer ID', 'City', 'Status', 'Created At', 'Payload'];
      docs.unshift(headers);
      const json2csvParser = new Json2csvParser({ fields });
      const csv = json2csvParser.parse(docs);
      return new ResponseDto(true, 'CSV generated successfully', 200, {
        csv,
        filename: 'transactions.csv',
        contentType: 'text/csv'
      });
    } else {
      return new ResponseDto(true, 'Transactions retrieved successfully', 200, { transactions: docs, pagination });
    }

  }

  async getTransactionLogs(page: number = 1, limit: number = 10) {
    return await (this.ondcTransactionLogModel as any).paginate({}, { page, limit });
  }

  async fetchOrderDetails(orderId: string) {
    if (!orderId) {
      throw new BadRequestException('Order ID is required');
    }

    // const normalizedOrderId = orderId.toString();

    // const order = await this.orderRepository.findOne({
    //   where: { external_order_id: normalizedOrderId },
    //   relations: [
    //     'customer',
    //     'order_items',
    //     'order_items.product_variant',
    //     'order_items.product_addon',
    //   ],
    // });

    // if (!order) {
    //   throw new NotFoundException('Order not found');
    // }

    // const invoices = await this.invoiceRepository.find({
    //   where: { order: { id: order.id } },
    //   relations: [
    //     'order',
    //     'order.invoices',
    //     'order.customer',
    //     'order.timeline',
    //     'invoice_items',
    //     'invoice_items.order_item',
    //     'invoice_items.order_item.product_variant',
    //     'invoice_items.order_item.product_addon',
    //   ],
    //   order: { created_at: 'DESC' },
    // });

    // const auditTrail = await this.auditLogRepository.find({
    //   where: { order: { id: order.id } },
    //   relations: ['invoice'],
    //   order: { created_at: 'ASC' },
    // });

    // const orderPayload = DtoFactory.orderDto(order);
    // const invoicesPayload = await DtoFactory.invoiceDtoArray(invoices, false);
    // const auditTrailPayload = DtoFactory.auditLogDtoArray(auditTrail);

    // return new ResponseDto(true, 'Order details fetched successfully', 200, {
    //   order: orderPayload,
    //   invoices: invoicesPayload,
    //   audit_trail: auditTrailPayload,
    // });
    const responsePayload = await this.buildOndcOrderStatusPayload(orderId, false);
    if (!responsePayload) {
      throw new BadRequestException('Failed to build order status payload');
    }
    delete responsePayload.is_from_buyer;
    return new ResponseDto(true, 'Order details fetched successfully', 200, responsePayload);
  }

  async syncStoreToTazty(storeId: number) {
    console.log('storeId: ', storeId);

    if (!storeId) {
      throw new BadRequestException('Store ID is required');
    }

    const store = await this.storeRepository.findOne({ where: { id: storeId, organization_code: 'tazty', status: 'active' }, relations: ['config'] });
    if (!store) {
      throw new NotFoundException('Store not found');
    }

    if (!store.config.is_ondc_enabled) {
      throw new BadRequestException('Store is not enabled for Tazty');
    }

    const buyerBase = (process.env.TAZTY_BUYER_API_BASE_URL || '').trim();
    if (!buyerBase) {
      throw new BadRequestException('TAZTY_BUYER_API_BASE_URL is not configured');
    }

    if (this.outboundSyncQueueService.isEnabled()) {
      try {
        const referenceId = `catalog-${storeId}-${randomUUID()}`;
        await this.outboundSyncQueueService.enqueueOutboundJob({
          type: OUTBOUND_JOB_TYPE_BUYER_CATALOG_REFRESH,
          referenceId,
          target: 'buyer',
          path: '/ondc-search/catalog-refresh',
          buyerSkipApiPrefix: true,
          payload: { storeId: storeId.toString() },
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        });
        return new ResponseDto(true, 'Catalog refresh queued for buyer', 202, {
          queued: true,
          reference_id: referenceId,
        });
      } catch (e) {
        throw new BadRequestException(
          `Failed to queue catalog refresh: ${(e as Error).message}`,
        );
      }
    }

    const url = `${buyerBase}/ondc-search/catalog-refresh`;
    const response = await axios.post(
      url,
      { storeId: storeId.toString() },
      { headers: { 'Content-Type': 'application/json' } },
    );

    if (response.status !== 201 || response.data.success !== true) {
      throw new BadRequestException('Failed to push store to Tazty');
    }

    return new ResponseDto(true, 'Store synced to Tazty successfully', 200, {
      data: response.data,
    });
  }

  async syncToOndc(syncStoresDto: SyncStoresDto) {
    const { storeId, status, productIds } = syncStoresDto;
    if (!storeId) {
      return new ResponseDto(false, 'Store ID is required', 400);
    }
    const numericStoreId = Number(storeId);
    if (Number.isNaN(numericStoreId)) {
      return new ResponseDto(false, 'Invalid store ID', 400);
    }

    const store = await this.storeRepository.findOne({
      where: { id: numericStoreId },
      relations: ['category'],
    });

    if (!store) {
      return new ResponseDto(false, 'Store not found', 404);
    }

    const storePayload = {
      id: store.id.toString(),
      category: store.category.name,
      status: status,
      product_ids: productIds,
    };

    const payload ={
      stores: [storePayload]
    }

    const bppUri = process.env.ONDC_BPP_URI;
    if (!bppUri) {
      throw new BadRequestException('ONDC_BPP_URI is not configured');
    }
    const url = `${bppUri.replace(/\/+$/, '')}/events/sync-stores`;
    this.logger.log(`[ONDC] Syncing stores to ONDC (${bppUri})`, JSON.stringify(payload));
    const response = await axios.post(url, payload, {
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
    });
    if (response.status !== 200 || response.data.success !== true) {
      return new ResponseDto(false, 'Failed to sync stores to ONDC', 500);
    }else{  
      return new ResponseDto(true, 'Stores synced to ONDC successfully', 200, {
        data: response.data,
      });
    }
  }

  /**
   * Normalizes the payload and POSTs to the ONDC seller adapter (`ONDC_BPP_URI` /events/order-status).
   * Invoked from invoice flows via direct service call.
   */
  async handleOrderStatusUpdate(payload: OndcOrderStatusUpdateMessage) {
    if (!payload) {
      throw new BadRequestException('Payload is required');
    }

    const bppUri = process.env.ONDC_BPP_URI;
    if (!bppUri) {
      throw new BadRequestException('ONDC_BPP_URI is not configured');
    }

    const url = `${bppUri.replace(/\/+$/, '')}/events/order-status`;
    this.logger.log(`[ONDC] Direct order status push → seller adapter (${url})`);

    // Seller-adapter hosts frequently serve an incomplete TLS chain (no intermediate cert),
    // which Node rejects with `unable to verify the first certificate`. Allow opting out of
    // strict verification via env without disabling it globally for the process.
    const rejectUnauthorized =
      (process.env.ONDC_BPP_TLS_REJECT_UNAUTHORIZED ?? 'false').toLowerCase() !== 'false';
    const httpsAgent = url.startsWith('https://')
      ? new HttpsAgent({ rejectUnauthorized, keepAlive: true })
      : undefined;

    let response;
    try {
      response = await axios.post(url, payload, {
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        timeout: 15000,
        httpsAgent,
        validateStatus: () => true,
        maxContentLength: 5 * 1024 * 1024,
        maxBodyLength: 5 * 1024 * 1024,
      });
    } catch (error: any) {
      const cause = error?.code ?? error?.message ?? 'unknown';
      this.logger.error(
        `[ONDC] Seller adapter request failed (${url}): ${cause}`,
      );
      throw new BadRequestException(
        `Failed to reach ONDC seller adapter: ${cause}`,
      );
    }

    if (response.status < 200 || response.status >= 300) {
      const bodyPreview =
        typeof response.data === 'string'
          ? response.data.slice(0, 500)
          : JSON.stringify(response.data ?? {}).slice(0, 500);
      this.logger.error(
        `[ONDC] Seller adapter returned ${response.status} (${url}): ${bodyPreview}`,
      );
      throw new BadRequestException(
        `Failed to push order status to ONDC seller adapter (HTTP ${response.status})`,
      );
    }

    return new ResponseDto(
      true,
      'Order status pushed to ONDC seller adapter successfully',
      200,
      { data: response.data },
    );
  }

  private normalizeOrderStatusPayload(
    payload: OndcOrderStatusUpdateMessage,
  ): Record<string, unknown> {
    if (payload == null || typeof payload !== 'object') {
      throw new BadRequestException('Invalid ONDC order status message body');
    }
    const p = payload as Record<string, unknown>;
    if (
      p.event === 'order.status_updated' &&
      p.data != null &&
      typeof p.data === 'object'
    ) {
      return p;
    }
    if (p.data != null && typeof p.data === 'object') {
      return {
        event: 'order.status_updated',
        data: p.data as Record<string, unknown>,
      };
    }
    return {
      event: 'order.status_updated',
      data: p,
    };
  }

  /**
   * Builds ONDC adapter payload in the current seller-adapter contract.
   */
  public async buildOndcOrderStatusPayload(ondcOrderId: string, isFromBuyer: boolean): Promise<Record<string, unknown> | null> {

    const order = await this.orderRepository.findOne({ where: { external_order_id: ondcOrderId }, relations: ['order_items'] });
    if (!order) {
      this.logger.warn(
        `[GENERATE_INVOICE] ONDC status push skipped: order not found for ondc_order_id ${ondcOrderId}`,
      );
      return null;
    }

    const storeId = order.store_data?.id;
    if (storeId == null || !order.external_order_id) {
      this.logger.warn(
        `[GENERATE_INVOICE] ONDC status push skipped: missing store_data.id or external_order_id for order ${order.id}`,
      );
      return null;
    }

    const ondcOrderStatusValues = new Set([
      'created',
      'part-billed',
      'billed',
      'part-shipped',
      'shipped',
      'part-completed',
      'completed',
      'cancelled',
    ]);
    const orderStatusRaw = (order.status || '').toLowerCase();
    const order_status = ondcOrderStatusValues.has(orderStatusRaw)
      ? orderStatusRaw
      : 'created';

    const invoiceStatusMap: Record<string, string> = {
      pending: 'pending',
      billed: 'billed',
      packed: 'packed',
      'agent-assigned': 'agent assigned',
      'out-for-delivery': 'out for delivery',
      'pickup-failed': 'pickup failed',
      picked: 'picked',
      'in-transit': 'in transit',
      'at-destination-hub': 'at destination hub',
      'delivery-failed': 'delivery failed',
      delivered: 'delivered',
      cancelled: 'cancelled',
      created: 'Return_Initiated',
      approved: 'Return_Approved',
      'return-picked': 'Return_Picked',
      'return-pick-failed': 'Return_Pick_Failed',
      'return-delivered': 'Return_Delivered',
      rejected: 'Return_Rejected',
      liquidated: 'Liquidated',
    };
    const mapInvoiceItems = (invoiceItems: InvoiceItem[]) =>
      invoiceItems
        .map((ii) => {
          const lineId = ii.order_item?.fid ?? String(ii.order_item?.id ?? '');
          if (!lineId) {
            return null;
          }
          const orderItem = ii.order_item;
          const quantity = Number(ii.quantity) || 0;
          const price = Number(orderItem?.price ?? 0);
          const gstPrice = Number(orderItem?.gst_price ?? 0);
          return {
            id: String(lineId),
            productId: String(orderItem?.product_id ?? ''),
            quantity,
            price,
            gst_price: gstPrice,
            total_tax: Number((gstPrice * quantity).toFixed(2)),
            total_price: Number((price * quantity).toFixed(2)),
            return_image: ii.return_image ?? '',
            ttl_approval: ii.ttl_approval ?? '',
            ttl_reverseqc: ii.ttl_reverseqc ?? '',
            return_reason_code: ii.return_reason?.code ?? '',
            return_reason:
              ii.return_reason?.reason ?? ii.return_reason?.code ?? '',
            return_window: ii.return_window,
          };
        })
        .filter(
          (
            x,
          ): x is {
            id: string;
            productId: string;
            quantity: number;
            price: number;
            gst_price: number;
            total_tax: number;
            total_price: number;
            return_reason_code: string;
            return_image: string;
            ttl_approval: string;
            ttl_reverseqc: string;
            return_reason: string;
            return_window: number;
          } => x != null,
        );

    const allOrderInvoices = await this.invoiceRepository.find({
      where: { order: { id: order.id } },
      relations: [
        'invoice_items',
        'invoice_items.order_item',
        'invoice_items.return_reason',
        'cancel_reason',
      ],
      order: { id: 'ASC' },
    });

    const invoices = allOrderInvoices
      .map((inv) => {
        const invoiceStatusRaw = (inv.status || '').toLowerCase();
        const status = invoiceStatusMap[invoiceStatusRaw] ?? 'pending';
        const items = mapInvoiceItems(inv.invoice_items ?? []);
        if (items.length < 1) {
          return null;
        }
        return {
          id: String(inv.id),
          type: inv.type,
          status,
          items,
          ...(inv.type === 'cancel'
            ? {
              cancel_code: inv.cancel_reason?.code,
              cancel_reason: inv.cancel_reason?.reason,
            }
            : {}),
          ...(inv.type === 'return'
            ? {
              external_reference_value: inv.external_reference_value,
            }
            : {}),
        };
      })
      .filter(
        (
          inv,
        ): inv is {
          id: string;
          type: 'bill' | 'cancel' | 'return';
          status: string;
          cancel_code?: string;
          cancel_reason?: string;
          external_reference_value?: string;
          items: {
            id: string;
            productId: string;
            quantity: number;
            price: number;
            gst_price: number;
            total_tax: number;
            total_price: number;
            return_image: string;
            ttl_approval: string;
            ttl_reverseqc: string;
            return_reason_code: string;
            return_reason: string;
            return_window: number;
          }[];
        } => inv != null,
      );

    if (invoices.length < 1) {
      this.logger.warn(
        `[GENERATE_INVOICE] ONDC status push skipped: no billable line ids for order ${order.order_code}`,
      );
    }

    const auditsRaw = await this.auditLogRepository.find({
      where: { order: { id: order.id }, type: 'invoice' },
      relations: ['order', 'invoice'],
      order: { created_at: 'ASC' },
      select: {
        id: true,
        type: true,
        status: true,
        order: {
          id: true,
        },
        invoice: {
          id: true,
        },
        created_at: true,
        updated_at: true,
      },
    });
    const audits = auditsRaw.map((audit) => ({
      // type: audit.type,
      // orderId: String(audit.order?.id ?? ''),
      invoiceId: audit.invoice?.id != null ? String(audit.invoice.id) : null,
      status: audit.status,
      createdAt: new Date(audit.created_at).toISOString(),
      updatedAt: new Date(audit.updated_at).toISOString(),
    }));

    const orderItems = order.order_items.map((item) => ({
      id: String(item.product_id),
      name: item.product_name,
      image: item.product_image,
      quantity: Number(item.quantity),
      price: Number(item.price),
      gst_price: Number(item.gst_price),
      is_gst_inclusive: item.is_gst_inclusive,
      total_tax: Number((item.gst_price * item.quantity).toFixed(2)),
      total_price: Number((item.price * item.quantity).toFixed(2)),
      is_cancellable: item.is_cancellable,
      is_returnable: item.is_returnable,
      return_window: Number(item.return_window),
      billed_quantity: Number(item.billed_quantity),
      cancelled_quantity: Number(item.cancelled_quantity),
      returned_quantity: Number(item.returned_quantity),
    }));

    return {
      is_from_buyer: isFromBuyer,
      store_id: String(storeId),
      store_name: String(order.store_data?.name ?? ''),
      order_id: order.external_order_id,
      order_status: order.status,
      order_items: orderItems,
      // seller_order_id: String(order.id),
      // order,
      invoices,
      audits,
    };
  }

  async cancelOrder(dto: UpdateOrderCancelDto) {
    const { external_order_id, cancel_code, cancel_reason, cancelled_by } = dto;
    console.log('cancelByOrder DTO:', dto);
    const order = await this.orderRepository.findOne({
      where: { external_order_id },
      relations: ['order_items', 'store', 'store.config'],
    });
    console.log('cancelByOrder DTO:', external_order_id);
    if (!order) {
      return new ResponseDto(false, 'Order not found', 404);
    }

    if (
      // ['cancelled', 'completed'].includes(order.status) ||
      // (order.payment_method !== 'cod' && order.status !== 'billed')
      order.status != 'pending'
    ) {
      return new ResponseDto(
        false,
        `Order cannot be cancelled in ${order.status} state.`,
        400,
      );
    }

    let cancelReasonId: number | undefined;

    if (cancel_code) {
      const cancelReason = await this.orderCancelReasonRepository.findOne({
        where: { code: cancel_code },
      });
      if (!cancelReason) {
        return new ResponseDto(false, 'Invalid cancel reason', 400);
      }
      cancelReasonId = cancelReason.id;
    }

    const response = await this.invoiceService.generate({
      order_id: order.id,
      type: 'cancel',
      cancel_reason_id: cancelReasonId,
      cancel_entire_order: true,
      items: [],
      preparation_time: order.preparation_time,
      is_from_buyer: cancelled_by === 'buyer',
    });

    if (response.statusCode === 201 || response.statusCode === 200) {
      order.status = 'cancelled';

      for (const item of order.order_items) {
        item.cancelled_quantity = item.quantity;
      }

      await this.orderRepository.save(order);

      // const billInvoice = await this.invoiceRepository.findOne({
      //   where: { order: { id: order.id }, type: 'bill' },
      // });

      // if (billInvoice?.id) {
      //   try {
      //     await this.invoiceService.createCancelShipment(billInvoice.id);
      //   } catch (err: any) {
      //     this.logger.warn(
      //       `Shiprocket/partner cancel failed for order ${order.id}: ${err?.message}`,
      //     );
      //   }
      // }

      return new ResponseDto(true, 'Order cancelled successfully', 200);
    } else {
      this.logger.error(`Order Cancellation failed for order ${order.id}: ${response.message}`);
      return new ResponseDto(false, "Order Cancellation failed", response.statusCode);
    }
  }

  async returnInvoice(orderReturnDto: OrderReturnDto) {
    const order = await this.orderRepository.findOne({
      where: { external_order_id: orderReturnDto.order_id },
      relations: ['order_items'],
    });
    if (!order) {
      throw new ResponseDto(
        false,
        `Order with id ${orderReturnDto.order_id} not found`,
        404,
      );
    }

    for (const item of orderReturnDto.items) {
      const orderItem = order.order_items.find(
        (detail) => detail.product_id.toString() === item.id.toString(),
      );

      if (!orderItem) {
        throw new ResponseDto(false, `Order item not found`, 404);
      }

      if (orderItem.is_returnable === false) {
        throw new ResponseDto(false, `Product with id ${item.id} is not returnable`, 400);
      }
    }

    const returnInvoiceDto: ReturnInvoiceDto = {
      order_id: order.id,
      store_id: order.store_data?.id,
      items: orderReturnDto.items.map((item) => ({
        product_id: item.id,
        quantity: item.quantity,
        return_reason: item.return_reason,
        ttl_approval: item.ttl_approval,
        ttl_reverseqc: item.ttl_reverseqc,
        return_image: item.return_image,
      })),
      is_from_buyer: orderReturnDto.is_from_buyer,
      external_reference_value: orderReturnDto.external_reference_value,
    };

    const invoice = await this.invoiceService.returnInvoice(returnInvoiceDto);

    if (!invoice) {
      return new ResponseDto(false, 'Error generating return invoice', 400);
    }

    return new ResponseDto(true, 'Invoice Created Successfully', 200);
  }

}
