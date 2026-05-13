import { Category } from 'src/category/entities/category.entity';
import { CategoryViewResponseDto } from 'src/category/dto/response/category-response.dto';
import {
  StoreBasicResponseDto,
  StoreListResponseDto,
} from 'src/stores/dto/response/store-response.dto';
import { Store } from 'src/stores/entities/store.entity';
import { Customer } from 'src/customers/entities/customer.entity';
import {
  CustomerBillingAddressResponseDto,
  CustomerResponseDto,
} from 'src/customers/dto/response/customer-response.dto';
import { Order } from 'src/orders/entities/order.entity';
import {
  OrderItemResponseDto,
  OrderListResponseDto,
  OrderResponseDto,
  ShippingAddressResponseDto,
} from 'src/orders/dto/response/order-response.dto';
import { OrderItem } from 'src/orders/entities/order-item.entity';
import { CustomerBillingAddress } from 'src/customers/entities/customer-billing-address.entity';
import { CustomerShippingAddress } from 'src/customers/entities/customer-shipping-address.entity';
import { Product } from 'src/products/entities/product.entity';
import { ProductCategory } from 'src/product-categories/entities/product-category.entity';
import { SubCategoryResponseDto } from 'src/product-categories/dto/response/subcategory-response.dto';
import {
  ProductAddonResponseDto,
  ProductBasicResponseDto,
  ProductIdResponseDto,
  ProductListResponseDto,
  productPriceResponseDto,
  ProductVariantResponseDto,
} from 'src/products/dto/response/product-response.dto';
import { CustomizationCategory } from 'src/customization-categories/entities/customization-category.entity';
import {
  CustomizationCategoryConfigResponseDto,
  CustomizationCategoryResponseDto,
} from 'src/customization-categories/dto/response/customization-category-response.dto';
import { CustomizationCategoryConfig } from 'src/customization-categories/entities/customization-category-config.entity';
import { OrderCancelReason } from 'src/order-cancel-reasons/entities/order-cancel-reason.entity';
import { OrderCancelReasonResponseDto } from 'src/order-cancel-reasons/dto/response/order-cancel-reason-response.dto';
import { OrderReturnReason } from 'src/order-return-reasons/entities/order-return-reason.entity';
import { OrderReturnReasonResponseDto } from 'src/order-return-reasons/dto/response/order-return-reason-response.dto';
import { Invoice } from 'src/invoices/entities/invoice.entity';
import {
  InvoiceItemResponseDto,
  InvoiceListResponseDto,
  InvoiceResponseDto,
  SlaInfo,
  DeliveryTimeInfo,
} from 'src/invoices/dto/response/invoice-response.dto';
import { InvoiceItem } from 'src/invoices/entities/invoice-item.entity';
import { Role } from 'src/roles/entities/role.entity';
import { RoleResponseDto } from 'src/roles/dto/response/role-response.dto';
import { User } from 'src/users/entities/user.entity';
import { UserResponseDto } from 'src/users/dto/response/user-response.dto';
import { ProductVariant } from 'src/products/entities/product-variants.entity';
import { ProductAddon } from 'src/products/entities/product-addon.entity';
import { AuditLog } from 'src/audit-logs/entities/audit-log.entity';
import { AuditLogResponseDto } from 'src/audit-logs/dto/response/audit-log-response.dto';

export class DtoFactory {
  static storeListDto(store: Store): StoreListResponseDto {
    const dto = new StoreListResponseDto();
    dto.id = store.id;
    dto.name = store.name;
    dto.display_name = store.display_name;
    dto.logo = store.logo;
    dto.address1 = store.address?.address1;
    dto.address2 = store.address?.address2;
    dto.address3 = store.address?.address3;
    dto.latitude = store.address.latitude;
    dto.longitude = store.address.longitude;
    dto.city = store.address?.city;
    dto.phone_number = store.address?.phone_number;
    dto.email = store.address?.email;
    dto.status = store.status;
    if (store.status === 'pending') {
      if (store.is_kyc_verified) {
        dto.status_description = "KYC verified";
      } else {
        dto.status_description = "KYC verification pending";
      }
      if (store.logo) {
        dto.status_description += " and Logo uploaded";
      } else {
        dto.status_description += " and Logo not uploaded";
      }
      dto.buyer_app_visibility = false;
    }
    else if (store.status === 'active') {
      dto.status_description = "Store is Active";
      if (store.config?.is_ondc_enabled) {
        dto.buyer_app_visibility = true;
      } else {
        dto.buyer_app_visibility = false;
      }
    }
    else if (store.status === 'inactive') {
      dto.status_description = "Store is Inactive";
      dto.buyer_app_visibility = false;
    }
    else {
      dto.status_description = "";
      dto.buyer_app_visibility = false;
    }
    dto.category = this.categoryListDto(store.category);
    dto.is_kyc_verified = store.is_kyc_verified;
    dto.location_type = store.location_type;
    dto.store_role = store.store_role;
    dto.food_type = store.food_type || '';
    if (store.store_role === 'branch') {
      dto.parent_store_id = store.parent_store?.id || 0;
    }
    return dto;
  }

  static storeListDtoArray(
    stores: Store[],
    reviewMap?: Map<number, { count: number; avg: number }>
  ): StoreListResponseDto[] {

    return stores.map((store) => {
      const dto = this.storeListDto(store);

      if (reviewMap && reviewMap.has(store.id)) {
        const review = reviewMap.get(store.id);
        dto.review_count = review?.count;
        dto.average_rating = review?.avg;
      } else {
        dto.review_count = 0;
        dto.average_rating = null;
      }

      return dto;
    });
  }

  static storeBasicDto(store: Store): StoreBasicResponseDto {
    return {
      id: store.id,
      name: store.name,
    };
  }

  static storeBasicDtoArray(stores: Store[]): StoreBasicResponseDto[] {
    return stores
      .filter((store) => store !== null && store !== undefined)
      .map((store) => this.storeBasicDto(store));
  }

  static productListDto(product: Product): ProductListResponseDto {
    return {
      id: product.id,
      name: product.name,
      thumbnail_image: product.thumbnail_image,
      original_price: product.original_price,
      discount_type: product.discount_type,
      discount_value: product.discount_value,
      price: product.price,
      category: this.subCategoryListDto(product.category),
      stock: product.stock_quantity,
      status: product.status,
      have_variant: product.have_variant,
      variants: product.variants.map((variant) =>
        this.productVariantListDto(variant),
      ),
      review_count: 0,
      average_rating: null,
    };
  }

  static productBasicDto(product: Product): ProductBasicResponseDto {
    return {
      id: product?.id,
      name: product?.name,
      thumbnail_image: product?.thumbnail_image,
      original_price: product?.original_price,
      discount_type: product?.discount_type,
      discount_value: product?.discount_value,
      price: product?.price,
      stock: product?.stock_quantity,
      status: product?.status,
    };
  }

  static productVariantListDto(
    productVariant: ProductVariant,
  ): ProductVariantResponseDto {
    return {
      id: productVariant.id,
      fid: productVariant.fid,
      name: productVariant.name,
      image: productVariant.image ?? '',
      original_price: productVariant.original_price,
      price: productVariant.price,
      stock: productVariant.stock_quantity,
      status: true,
    };
  }

  // static productListDtoArray(products: Product[]): ProductListResponseDto[] {
  //   return products.map((product) => this.productListDto(product));
  // }

  static productListDtoArray(
    products: Product[],
    reviewMap?: Map<number, { count: number; avg: number }>
  ) {
    return products.map((product) => {
      const dto = this.productListDto(product);

      const review = reviewMap?.get(product.id);

      dto.review_count = review?.count ?? 0;
      dto.average_rating = review?.avg ?? null;

      return dto;
    });
  }

  static productIdDto(product: Product): ProductIdResponseDto {
    return {
      id: product?.id,
    };
  }

  static subCategoryListDto(
    subCategory: ProductCategory,
  ): SubCategoryResponseDto {
    return {
      id: subCategory.id,
      name: subCategory.name,
      description: subCategory.description ?? '',
      icon: subCategory.icon,
      status: subCategory.status,
    };
  }

  static categoryListDto(category: Category): CategoryViewResponseDto {
    const dto = new CategoryViewResponseDto();
    dto.id = category.id;
    dto.name = category.name;
    dto.description = category.description;
    dto.icon = category.icon;

    return dto;
  }

  static customerListDto(customer: Customer): CustomerResponseDto {
    return {
      id: customer.id,
      name: customer.name,
      email: customer.email || null,
      phone: customer.phone,
      billing_address: customer.billing_address?.map(address => this.customerBillingAddressDto(address)) || [],
    };
  }

  static customerBillingAddressDto(
    billingAddress: CustomerBillingAddress,
  ): CustomerBillingAddressResponseDto {
    return {
      id: billingAddress.id,
      address1: billingAddress.address1,
      address2: billingAddress.address2 ?? '',
      address3: billingAddress.address3 ?? '',
      city: billingAddress.city,
      state: billingAddress.state,
      pincode: billingAddress.pincode,
      gps: billingAddress.gps,
    };
  }

  static customerShippingAddressDto(
    shippingAddress: CustomerShippingAddress,
  ): ShippingAddressResponseDto {
    return {
      id: shippingAddress.id,
      address1: shippingAddress.address1,
      address2: shippingAddress.address2 ?? '',
      address3: shippingAddress.address3 ?? '',
      city: shippingAddress.city,
      state: shippingAddress.state,
      pincode: shippingAddress.pincode,
      gps: shippingAddress.gps,
    };
  }

  static orderListDto(order: Order): OrderListResponseDto {
    const billInvoice =
      order.invoices?.find((inv) => inv.type === 'bill') ?? order.invoices?.[0];
    return {
      id: order.id,
      order_code: order.order_code,
      order_date: order.created_at,
      total_amount: order.total_amount,
      status: order.status,
      payment_method: order.payment_method,
      order_through: order.order_through,
      delivery_type: order.delivery_type,
      payment_status: order.payment_status,
      invoice_payment_status: order.invoices?.[0]?.payment_status ?? null,
      preparation_time: order.preparation_time,
      instructions: order.instructions,
      external_order_id: order.external_order_id,
      tax_amount: order.tax_amount,
      discount_amount: order.discount_amount,
      sub_total: order.sub_total,
      shipping_charge: order.shipping_charge,
      tip_amount: order.tip_amount || 0,
      delivery_fee_tax: order.delivery_fee_tax || 0,
      cgst: order.cgst,
      sgst: order.sgst,
      igst: order.igst,
      customer: {
        id: order.customer.id,
        name: order.customer.name,
        email: order.customer.email || '',
        phone: order.customer.phone,
      },
      shipping_address: order.shipping_address_snapshot,
      billing_address: order.billing_address_snapshot,
      order_items: this.orderItemDtoArray(order.order_items),
      total_gross_amount: order.total_gross_amount,
      store: order.store
        ? {
          id: order.store.id,
          name: order.store.name,
          config: {
            delivery_charge_type:
              order.store.config?.delivery_charge_type,
          },
          address: order.store.address
            ? {
              id: order.store.address.id,
              address_line_1: order.store.address.address1,
              address_line_2: order.store.address.address2,
              address_line_3: order.store.address.address3,
              city: order.store.address.city,
              state: order.store.address.state,
              pincode: order.store.address.pincode,
              latitude: order.store.address.latitude,
              longitude: order.store.address.longitude,
              phone_number: order.store.address.phone_number
            }
            : null,
        }
        : undefined,
      pickup_code: billInvoice?.pickup_code ?? null,
      delivery_code: billInvoice?.delivery_code ?? null,
    };
  }

  static orderListDtoArray(orders: Order[]): OrderListResponseDto[] {
    return orders.map((order) => {
      const dto = this.orderListDto(order);
      const deliveryChargeType = order.store?.config?.delivery_charge_type;
      // Calculate order total excluding shipping charges and delivery fee tax
      if (deliveryChargeType !== 1) {
        const shippingCharge = parseFloat(Number(order.shipping_charge || 0).toFixed(2));
        const deliveryFeeTax = parseFloat(Number(order.delivery_fee_tax || 0).toFixed(2));
        const tipAmount = parseFloat(Number(order.tip_amount || 0).toFixed(2));
        const shippingChargeTotal = shippingCharge + deliveryFeeTax + tipAmount;
        const orderTotal = parseFloat(Number(order.total_amount || 0).toFixed(2)) - shippingChargeTotal;
        dto.shipping_charge = 0.00;
        dto.delivery_fee_tax = 0.00;
        dto.tip_amount = 0.00;
        dto.total_amount = orderTotal;
      }
      return dto;
    });
  }

  static orderItemDto(orderItem: OrderItem): OrderItemResponseDto {
    // const productData = this.productBasicDto(orderItem.product_id);

    return {
      id: orderItem.id,
      product_id: orderItem.fid,
      product_image: orderItem.product_image,
      product_name: orderItem.product_name,
      product_type: orderItem.product_type,
      quantity: orderItem.quantity,
      original_price: orderItem.original_price,
      price: orderItem.price,
      discount_type: orderItem.discount_type,
      discount_value: orderItem.discount_value,
      gst_price: orderItem.gst_price,
      is_gst_inclusive: orderItem.is_gst_inclusive,
      gst_percentage: orderItem.gst_percentage,
      total_price: orderItem.total_price,
      billed_quantity: orderItem.billed_quantity,
      cancelled_quantity: orderItem.cancelled_quantity,
      returned_quantity: orderItem.returned_quantity,
      return_window: orderItem.return_window,
      is_returnable: orderItem.is_returnable,
      is_cancellable: orderItem.is_cancellable,
    };
  }

  static orderItemDtoArray(orderItems: OrderItem[]): OrderItemResponseDto[] {
    return orderItems.map((orderItem) => this.orderItemDto(orderItem));
  }

  static orderDto(order: Order): OrderResponseDto {

    const deliveryChargeType = order.store?.config?.delivery_charge_type;

    let finalTotalAmount = parseFloat(
      Number(order.total_amount || 0).toFixed(2),
    );

    let shippingCharge = parseFloat(
      Number(order.shipping_charge || 0).toFixed(2),
    );
    let deliveryFeeTax = parseFloat(
      Number(order.delivery_fee_tax || 0).toFixed(2),
    );
    let tipAmount = parseFloat(
      Number(order.tip_amount || 0).toFixed(2),
    );

    if (deliveryChargeType !== 1) {
      const excludedCharges = shippingCharge + deliveryFeeTax + tipAmount;
      finalTotalAmount = finalTotalAmount - excludedCharges;

      shippingCharge = 0.0;
      deliveryFeeTax = 0.0;
      tipAmount = 0.0;
    }

    return {
      id: order.id,
      order_code: order.order_code,
      order_date: order.created_at.toISOString(),
      status: order.status,
      customer: {
        id: order.customer.id,
        name: order.customer.name,
        email: order.customer.email || '',
        phone: order.customer.phone,
      },
      billing_address: order.billing_address_snapshot,
      shipping_address: order.shipping_address_snapshot,
      store_data: order.store_data,
      order_through: order.order_through,
      delivery_type: order.delivery_type,
      payment_status: order.payment_status,
      payment_method: order.payment_method,
      preparation_time: order.preparation_time,
      instructions: order.instructions,
      external_order_id: order.external_order_id,
      tax_amount: order.tax_amount,
      discount_amount: order.discount_amount,
      sub_total: order.sub_total,
      shipping_charge: order.shipping_charge,
      tip_amount: order.tip_amount || 0,
      cgst: order.cgst,
      sgst: order.sgst,
      igst: order.igst,
      total_amount: parseFloat(finalTotalAmount.toFixed(2)),
      order_items: this.orderItemDtoArray(order.order_items),
    };
  }

  static customizationCategoryConfigDto(
    customizationCategoryConfig: CustomizationCategoryConfig,
  ): CustomizationCategoryConfigResponseDto {
    return {
      id: customizationCategoryConfig.id,
      field_type: customizationCategoryConfig.field_type,
      minimum: customizationCategoryConfig.minimum,
      maximum: customizationCategoryConfig.maximum,
      sequence: customizationCategoryConfig.sequence,
    };
  }

  static customizationCategoryListDto(
    customizationCategory: CustomizationCategory,
  ): CustomizationCategoryResponseDto {
    const customizationCategoryConfig = this.customizationCategoryConfigDto(
      customizationCategory.config,
    );
    return {
      id: customizationCategory.id,
      name: customizationCategory.name,
      default: customizationCategory.default,
      field_type: customizationCategoryConfig.field_type,
      minimum: customizationCategoryConfig.minimum,
      maximum: customizationCategoryConfig.maximum,
      sequence: customizationCategoryConfig.sequence,
    };
  }

  static customizationCategoryListDtoArray(
    customizationCategories: CustomizationCategory[],
  ): CustomizationCategoryResponseDto[] {
    return customizationCategories.map((customizationCategory) =>
      this.customizationCategoryListDto(customizationCategory),
    );
  }

  static orderCancelReasonDto(
    orderCancelReason: OrderCancelReason | null,
  ): OrderCancelReasonResponseDto | null {
    if (!orderCancelReason) return null;
    return {
      id: orderCancelReason.id,
      code: orderCancelReason.code,
      reason: orderCancelReason.reason,
      is_rto: orderCancelReason.is_rto,
      is_part_cancel: orderCancelReason.is_part_cancel,
      cancelled_by: orderCancelReason.cancelled_by,
    };
  }

  static orderReturnReasonDto(
    orderReturnReason: OrderReturnReason | null,
  ): OrderReturnReasonResponseDto | null {
    if (!orderReturnReason) return null;
    return {
      id: orderReturnReason.id,
      code: orderReturnReason.code,
      reason: orderReturnReason.reason,
    };
  }

  static auditLogDto(auditLog: AuditLog): AuditLogResponseDto {
    // Handle both cases: when updated_by is a number (from loadRelationIds) or an object (from full relation load)
    let updatedById: number | null = null;
    if (auditLog.updated_by) {
      updatedById = typeof auditLog.updated_by === 'number'
        ? auditLog.updated_by
        : (auditLog.updated_by as any)?.id ?? null;
    }

    return {
      id: auditLog.id,
      type: auditLog.type,
      store_id: auditLog.store?.id,
      order_id: auditLog.order?.id,
      invoice_id: auditLog.invoice?.id,
      status: auditLog.status,
      updated_by: updatedById,
      created_at: auditLog.created_at,
      updated_at: auditLog.updated_at,
    };
  }

  static auditLogDtoArray(auditLogs: AuditLog[]): AuditLogResponseDto[] {
    return auditLogs.map((auditLog) => this.auditLogDto(auditLog));
  }

  /**
   * Parses an ISO 8601 duration string (e.g. "PT30M", "PT1H") to decimal minutes.
   * Returns null if the string is absent or cannot be parsed.
   */
  private static parseIso8601ToMinutes(duration?: string | null): number | null {
    if (!duration) return null;
    const match = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(duration);
    if (!match) return null;
    const days    = Number(match[1] || 0);
    const hours   = Number(match[2] || 0);
    const minutes = Number(match[3] || 0);
    const seconds = Number(match[4] || 0);
    const total   = days * 1440 + hours * 60 + minutes + seconds / 60;
    return total > 0 ? Math.round(total * 100) / 100 : null;
  }

  private static computeDeliveryTime(invoice: Invoice): DeliveryTimeInfo {
    const timeline: any[] = invoice.order?.timeline ?? [];

    // ── agent-assigned ────────────────────────────────────────────────────────
    let assignedAt: Date | null = null;
    for (const t of timeline) {
      if (t.type === 'invoice' && t.status === 'agent-assigned') {
        const d = new Date(t.created_at);
        if (!assignedAt || d < assignedAt) assignedAt = d;
      }
    }
    // Fallback: agent_details.timestamps
    if (!assignedAt) {
      const raw = (invoice as any).agent_details?.timestamps?.assigned_at
        ?? (invoice as any).agent_details?.timestamps?.assignedAt;
      if (raw) assignedAt = new Date(String(raw));
    }
    // Fallback: agent_details.status_history
    if (!assignedAt) {
      for (const h of ((invoice as any).agent_details?.status_history ?? [])) {
        const s = String(h?.status ?? '').toLowerCase().replace(/-/g, '_');
        if (s === 'assigned') {
          const ts = h?.timestamp ?? h?.created_at;
          if (ts) { assignedAt = new Date(String(ts)); break; }
        }
      }
    }
    // Fallback: scalar subquery (__agentAssignedAt)
    if (!assignedAt && (invoice as any).__agentAssignedAt) {
      assignedAt = new Date((invoice as any).__agentAssignedAt);
    }

    // ── delivered ─────────────────────────────────────────────────────────────
    let deliveredAt: Date | null = null;
    for (const t of timeline) {
      if (
        (t.type === 'invoice' && t.status === 'delivered') ||
        (t.type === 'order'   && t.status === 'completed')
      ) {
        const d = new Date(t.created_at);
        if (!deliveredAt || d > deliveredAt) deliveredAt = d;
      }
    }
    // Fallback: agent_details.timestamps
    if (!deliveredAt) {
      const raw = (invoice as any).agent_details?.timestamps?.delivered_at
        ?? (invoice as any).agent_details?.timestamps?.deliveredAt;
      if (raw) deliveredAt = new Date(String(raw));
    }
    // Fallback: agent_details.status_history
    if (!deliveredAt) {
      for (const h of ((invoice as any).agent_details?.status_history ?? [])) {
        const s = String(h?.status ?? '').toLowerCase().replace(/-/g, '_');
        if (s === 'delivered') {
          const ts = h?.timestamp ?? h?.created_at;
          if (ts) {
            const d = new Date(String(ts));
            if (!deliveredAt || d > deliveredAt) deliveredAt = d;
          }
        }
      }
    }
    // Fallback: scalar subquery (__deliveredAt)
    if (!deliveredAt && (invoice as any).__deliveredAt) {
      deliveredAt = new Date((invoice as any).__deliveredAt);
    }

    if (!assignedAt || !deliveredAt || deliveredAt <= assignedAt) {
      return { assigned_at: assignedAt, delivered_at: deliveredAt, interval_time: null };
    }

    const totalMins = Math.max(0, Math.round((deliveredAt.getTime() - assignedAt.getTime()) / 60000));
    const hrs  = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    const intervalTime = hrs > 0
      ? (mins > 0 ? `${hrs} hr ${mins} mins` : `${hrs} hr`)
      : `${mins} mins`;

    return { assigned_at: assignedAt, delivered_at: deliveredAt, interval_time: intervalTime };
  }

  private static computeSla(invoice: Invoice): SlaInfo {
    const billedAt    = invoice.created_at ? new Date(invoice.created_at) : null;
    const agreedMins  = this.parseIso8601ToMinutes(invoice.preparation_time);

    // Find earliest packed timestamp — O(n) single pass, no sort
    let firstPackedAt: Date | null = null;
    for (const t of (invoice.order?.timeline ?? [])) {
      if (t.type === 'invoice' && t.status === 'packed') {
        const d = new Date(t.created_at);
        if (!firstPackedAt || d < firstPackedAt) firstPackedAt = d;
      }
    }

    // Fallback: scalar subquery value attached by findAll
    if (!firstPackedAt && (invoice as any).__firstPackedAt) {
      firstPackedAt = new Date((invoice as any).__firstPackedAt);
    }

    // Not packed yet — no calculation needed
    if (!firstPackedAt) {
      return { status: false, agreed_mins: agreedMins, billed_at: billedAt, packed_at: null, interval_time: null };
    }

    const packedTime = firstPackedAt.getTime();
    const billedTime = billedAt?.getTime() ?? packedTime;

    const totalMins = Math.round((packedTime - billedTime) / 60000);
    const hrs  = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    const intervalTime = hrs > 0
      ? (mins > 0 ? `${hrs} hr ${mins} mins` : `${hrs} hr`)
      : `${mins} mins`;

    let status = false;
    if (agreedMins !== null && invoice.order?.created_at) {
      status = (packedTime - new Date(invoice.order.created_at).getTime()) / 60000 > agreedMins;
    }

    return { status, agreed_mins: agreedMins, billed_at: billedAt, packed_at: firstPackedAt, interval_time: intervalTime };
  }

  static async invoiceDto(invoice: Invoice): Promise<InvoiceResponseDto> {
    const invoiceItems = invoice.invoice_items || [];
    const { summary } = await this.itemPriceCalculation(invoiceItems);

    // Use stored tip_amount and shipping_charge if available (preferred for performance)
    // Fallback to calculation for backward compatibility with existing invoices
    let shippingCharge: number;
    let deliveryFeeTax: number;
    let tipAmount: number;

    if (invoice.shipping_charge !== undefined && invoice.tip_amount !== undefined) {
      // Use stored values (new invoices)
      shippingCharge = Number(invoice.shipping_charge) || 0;
      deliveryFeeTax = Number(invoice.delivery_fee_tax) || 0;
      tipAmount = Number(invoice.tip_amount) || 0;
    } else {
      // Calculate dynamically (backward compatibility for old invoices without stored values)
      const charges = await this.calculateOrderLevelCharges(invoice);
      shippingCharge = charges.shippingCharge;
      deliveryFeeTax = charges.deliveryFeeTax;
      tipAmount = charges.tipAmount;
    }

    // Calculate total amount including order-level charges
    const totalAmount = Math.round(
      (summary.total + shippingCharge + tipAmount + deliveryFeeTax) * 100
    ) / 100;
    // console.log('invoice.order.store: ', invoice.order.store);

    return {
      id: invoice.id,
      order_id: invoice.order.id,
      code: invoice.code,
      customer: {
        id: invoice.order.customer.id,
        name: invoice.order.customer.name,
        email: invoice.order.customer.email || '',
        phone: invoice.order.customer.phone
      },
      shipping_address: invoice.order.shipping_address_snapshot,
      billing_address: invoice.order.billing_address_snapshot,
      instructions: invoice?.order?.instructions || '',
      store: invoice.order.store_data,
      payment_method: invoice.order.payment_method,
      payment_status: String(invoice.payment_status),
      invoice_date: invoice.created_at,
      type: invoice.type,
      status: invoice.status,
      sub_total: Number(summary.sub_total.toFixed(2)),
      tax_amount: Number(summary.total_tax.toFixed(2)),
      discount_amount: Number(summary.discount_total.toFixed(2)),
      cgst: Number(summary.cgst.toFixed(2)),
      sgst: Number(summary.sgst.toFixed(2)),
      shipping_charge: Number(shippingCharge.toFixed(2)),
      delivery_fee_tax: Number(deliveryFeeTax.toFixed(2)),
      tip_amount: Number(tipAmount.toFixed(2)),
      total_amount: Number(totalAmount.toFixed(2)),
      cancel_reason: await this.orderCancelReasonDto(invoice.cancel_reason),
      items: await Promise.all(
        invoiceItems.map((item) => this.invoiceItemDto(item)),
      ),
      external_reference_value: invoice.external_reference_value,
      is_from_buyer: invoice.is_from_buyer,
      timeline: this.auditLogDtoArray(invoice.order.timeline),
      preparation_time: invoice.preparation_time,
      delivery_reference_id: invoice.delivery_reference_id,
      tracking_id: invoice.tracking_id,
      agent_details: invoice.agent_details,
      store_config: invoice.order.store
        ? {
          id: invoice.order.store.id,
          name: invoice.order.store.name,
          config: {
            delivery_charge_type: invoice.order.store?.config?.delivery_charge_type ?? null,
          }
        } : null,
      pickup_code: invoice.pickup_code,
      delivery_code: invoice.delivery_code,
      platform_fee_tax: invoice.order.platform_fee_tax,
      platform_fee: invoice.order.platform_fee,
      total_gross_amount: invoice.order.total_gross_amount,
      sla: this.computeSla(invoice),
      delivery_time: this.computeDeliveryTime(invoice),
    };
  }

  static async invoiceDtoArray(
    invoices: Invoice[],
    isOverall?: boolean,
  ): Promise<InvoiceResponseDto[]> {
    return Promise.all(invoices.map(async (invoice) => {
      const dto = await this.invoiceDto(invoice);
      const deliveryChargeType = invoice.order.store?.config?.delivery_charge_type;
      const shippingCharge = parseFloat(Number(dto.shipping_charge || 0).toFixed(2));
      const deliveryFeeTax = parseFloat(Number(dto.delivery_fee_tax || 0).toFixed(2));
      const tipAmount = parseFloat(Number(dto.tip_amount || 0).toFixed(2));
      const shippingChargeTotal = shippingCharge + deliveryFeeTax + tipAmount;

      console.log('isOverall: ', isOverall);
      console.log('deliveryChargeType: ', deliveryChargeType);
      console.log('shippingChargeTotal: ', shippingChargeTotal);
      if (isOverall === false && deliveryChargeType !== 1) {
        console.log('inside if');
        console.log('dto.total_amount: ', dto.total_amount);
        console.log('shippingChargeTotal: ', shippingChargeTotal);
        const orderTotal = parseFloat(Number(dto.total_amount || 0).toFixed(2)) - shippingChargeTotal;
        dto.shipping_charge = 0.00;
        dto.delivery_fee_tax = 0.00;
        dto.tip_amount = 0.00;
        dto.total_amount = orderTotal;
        console.log('dto.total_amount: ', dto.total_amount);
      }
      return dto;
    }));
  }

  static async invoiceListDto(
    invoice: Invoice,
    isPacked: boolean,
  ): Promise<InvoiceListResponseDto> {
    const invoiceItems = invoice.invoice_items || [];
    const { summary } = await this.itemPriceCalculation(invoiceItems);

    // Use stored tip_amount and shipping_charge if available (preferred for performance)
    // Fallback to calculation for backward compatibility with existing invoices
    let shippingCharge: number;
    let deliveryFeeTax: number;
    let tipAmount: number;

    if (invoice.shipping_charge !== undefined && invoice.tip_amount !== undefined) {
      // Use stored values (new invoices)
      shippingCharge = Number(invoice.shipping_charge) || 0;
      deliveryFeeTax = Number(invoice.delivery_fee_tax) || 0;
      tipAmount = Number(invoice.tip_amount) || 0;
    } else {
      // Calculate dynamically (backward compatibility for old invoices without stored values)
      const charges = await this.calculateOrderLevelCharges(invoice);
      shippingCharge = charges.shippingCharge;
      deliveryFeeTax = charges.deliveryFeeTax;
      tipAmount = charges.tipAmount;
    }

    const deliveryChargeType = invoice.order.store?.config?.delivery_charge_type;
    let totalAmount: number;
    // Calculate total amount including order-level charges
    if (deliveryChargeType !== 1) {
      const shippingChargeTotal = shippingCharge + deliveryFeeTax + tipAmount;
      totalAmount =
        parseFloat(Number(invoice.order.total_amount || 0).toFixed(2)) -
        shippingChargeTotal;
      shippingCharge = 0.0;
      deliveryFeeTax = 0.0;
      tipAmount = 0.0;
    } else {
      totalAmount = Math.round(
        (summary.total + shippingCharge + deliveryFeeTax + tipAmount) * 100
      ) / 100;
    }

    return {
      id: invoice.id,
      order_id: invoice.order.id,
      order_code: invoice.order.order_code,
      external_order_id: invoice.order.external_order_id,
      payment_method: invoice.order.payment_method,
      payment_status: invoice.order.payment_status,
      invoice_date: invoice.created_at,
      status: invoice.status,
      type: invoice.type,
      instructions: invoice?.order?.instructions,
      sub_total: summary.sub_total,
      tax_amount: summary.total_tax,
      discount_amount: summary.discount_total,
      cgst: summary.cgst,
      sgst: summary.sgst,
      shipping_charge: shippingCharge,
      tip_amount: tipAmount,
      delivery_fee_tax: deliveryFeeTax,
      items: await Promise.all(invoiceItems.map((item) => this.invoiceItemDto(item))),
      customer: {
        id: invoice.order.customer.id,
        name: invoice.order.customer.name,
        email: invoice.order.customer.email || '',
        phone: invoice.order.customer.phone
      },
      shipping_address: invoice.order.shipping_address_snapshot,
      billing_address: invoice.order.billing_address_snapshot,
      total_amount: totalAmount,
      cancel_reason: this.orderCancelReasonDto(invoice.cancel_reason),
      preparation_time: invoice.preparation_time,
      delivery_reference_id: invoice.delivery_reference_id,
      tracking_id: invoice.tracking_id,
      agent_details: invoice.agent_details,
      store: invoice.order.store
        ? {
          id: invoice.order.store.id,
          name: invoice.order.store.name,
          config: {
            delivery_charge_type:
              invoice.order.store.config?.delivery_charge_type ?? null,
          },
          address: invoice.order.store.address
            ? {
              id: invoice.order.store.address.id,
              address_line_1: invoice.order.store.address.address1,
              address_line_2: invoice.order.store.address.address2,
              address_line_3: invoice.order.store.address.address3,
              city: invoice.order.store.address.city,
              state: invoice.order.store.address.state,
              pincode: invoice.order.store.address.pincode,
              latitude: invoice.order.store.address.latitude,
              longitude: invoice.order.store.address.longitude,
              phone_number: invoice.order.store.address.phone_number
            }
            : null,

        }
        : undefined,
      pickup_code: invoice.pickup_code,
      delivery_code: invoice.delivery_code,
      isPacked: isPacked,
      total_gross_amount: invoice.order.total_gross_amount,
      sla: this.computeSla(invoice),
      delivery_time: this.computeDeliveryTime(invoice),
    };
  }

  static async invoiceListDtoArray(
    invoices: Invoice[],
    packedMap: Map<number, boolean>,
  ): Promise<InvoiceListResponseDto[]> {
    return Promise.all(
      invoices.map((invoice) =>
        this.invoiceListDto(
          invoice,
          packedMap.get(invoice.id) ?? false
        )
      )
    );
  }

  static productPriceDto(product: Product): productPriceResponseDto {
    return {
      id: product.id,
      name: product.name,
      original_price: product.original_price,
      price: product.price,
      discount_type: product.discount_type,
      discount_value: product.discount_value,
      gst_percentage: product.gst_percentage,
      gst_price: product.gst_price,
    };
  }

  static async invoiceItemDto(
    invoiceItem: InvoiceItem,
  ): Promise<InvoiceItemResponseDto> {
    const orderItemDto = this.orderItemDto(invoiceItem.order_item);
    // const productIdDto = this.productIdDto(invoiceItem.order_item.product);

    const { items } = await this.itemPriceCalculation(invoiceItem);
    const priceData = items[0];

    return {
      id: invoiceItem.id,
      invoice_id: invoiceItem.invoice?.id,
      order_item_id: orderItemDto.id,
      product_type: orderItemDto.product_type,
      product_id: orderItemDto.product_id,
      product_name: orderItemDto.product_name,
      quantity: priceData.quantity,
      original_price: priceData.prices.original_price,
      price: priceData.prices.price,
      discount_type: priceData.prices.discount_type,
      discount_value: priceData.prices.discount_value,
      is_gst_inclusive: priceData.prices.is_gst_inclusive,
      gst_percentage: priceData.prices.gst_percentage,
      total_price: priceData.total_amount,
      return_reason: await this.orderReturnReasonDto(invoiceItem.return_reason),
      ttl_approval: invoiceItem.ttl_approval,
      ttl_reverseqc: invoiceItem.ttl_reverseqc,
      return_image: invoiceItem.return_image,
    };
  }

  static async itemPriceCalculation(itemsOrItem: InvoiceItem[] | InvoiceItem) {
    const itemsArray = Array.isArray(itemsOrItem) ? itemsOrItem : [itemsOrItem];

    const invoiceItems = itemsArray.map((item) => {
      const { order_item, quantity } = item;
      const originalPrice = Number(order_item.original_price);
      const basePrice = Number(order_item.price);
      const discountType = order_item.discount_type;
      const discountValue = Number(order_item.discount_value);
      const gstPercentage = Number(order_item.gst_percentage);
      const isGstInclusive = order_item.is_gst_inclusive;

      let discountAmountPerUnit = discountValue;
      if (discountType == 'percentage') {
        discountAmountPerUnit = (discountValue / 100) * originalPrice;
      }

      let rateWithGst: number, rateWithoutGst: number, gstAmount: number;

      if (isGstInclusive) {
        const priceExcludingGst = basePrice / (1 + gstPercentage / 100);
        gstAmount = basePrice - priceExcludingGst;
        rateWithoutGst = priceExcludingGst * quantity;
        rateWithGst = basePrice * quantity;
      } else {
        gstAmount = (gstPercentage / 100) * basePrice;
        rateWithoutGst = basePrice * quantity;
        rateWithGst = (basePrice + gstAmount) * quantity;
      }

      const totalDiscount = discountAmountPerUnit * quantity;

      return {
        product_id: order_item.fid,
        name: order_item.product_name,
        quantity,
        prices: {
          original_price: originalPrice,
          price: basePrice,
          discount_type: order_item.discount_type,
          discount_value: order_item.discount_value,
          is_gst_inclusive: order_item.is_gst_inclusive,
          gst_percentage: gstPercentage,
        },
        rate_with_gst: rateWithGst,
        rate_without_gst: rateWithoutGst,
        gst_amount: gstAmount * quantity,
        discount_amount: totalDiscount,
        total_amount: basePrice * quantity,
      };
    });

    const summary = invoiceItems.reduce(
      (acc, item) => {
        acc.sub_total += item.prices.price * item.quantity;
        acc.total_tax += item.gst_amount;
        acc.discount_total += item.discount_amount;
        acc.cgst += item.gst_amount / 2;
        acc.sgst += item.gst_amount / 2;
        acc.total =
          acc.sub_total +
          (itemsArray[0]?.order_item.is_gst_inclusive ? 0 : acc.total_tax);
        return acc;
      },
      {
        sub_total: 0,
        total_tax: 0,
        discount_total: 0,
        cgst: 0,
        sgst: 0,
        total: 0,
      },
    );

    return {
      items: invoiceItems,
      summary,
    };
  }

  /**
   * Calculate order-level charges (shipping_charge and tip_amount) based on Approach 1:
   * - CANCEL invoices: Always include tip/shipping (cancellation happens before billing)
   * - BILL invoices: Include tip/shipping only if no other invoices (bill or cancel) exist
   * - RETURN invoices: Never include tip/shipping (returns happen after billing)
   */
  static async calculateOrderLevelCharges(invoice: Invoice): Promise<{ shippingCharge: number; tipAmount: number; deliveryFeeTax: number }> {
    // Safety check: ensure order exists
    if (!invoice.order) {
      return { shippingCharge: 0, tipAmount: 0, deliveryFeeTax: 0 };
    }

    const order = invoice.order;
    const orderInvoices = order.invoices || [];

    // RETURN invoices: Never include tip/shipping (returns happen after billing)
    if (invoice.type === 'return') {
      return { shippingCharge: 0, tipAmount: 0, deliveryFeeTax: 0 };
    }

    // CANCEL invoices: Always include tip/shipping (cancellation happens before billing)
    if (invoice.type === 'cancel') {
      const shippingCharge = Number(order.shipping_charge) || 0;
      const deliveryFeeTax = Number(order.delivery_fee_tax) || 0;
      const tipAmount = Number(order.tip_amount) || 0;
      return {
        shippingCharge: Math.round(shippingCharge * 100) / 100,
        tipAmount: Math.round(tipAmount * 100) / 100,
        deliveryFeeTax: Math.round(deliveryFeeTax * 100) / 100
      };
    }

    // BILL invoices: Include tip/shipping only if this is the first invoice
    // Check if any other invoices (bill or cancel) exist for this order
    // Filter by ID to exclude current invoice (handle case where invoice.id might be undefined)
    const otherInvoices = orderInvoices.filter(inv =>
      invoice.id && inv.id && inv.id !== invoice.id && (inv.type === 'bill' || inv.type === 'cancel')
    );

    // If other invoices (bill or cancel) exist, this BILL invoice shouldn't get tip/shipping
    // This ensures only the first invoice gets the order-level charges
    if (otherInvoices.length > 0) {
      return { shippingCharge: 0, tipAmount: 0, deliveryFeeTax: 0 };
    }

    // This is the first invoice (no other bill or cancel invoices exist), include full tip/shipping
    const shippingCharge = Number(order.shipping_charge) || 0;
    const deliveryFeeTax = Number(order.delivery_fee_tax) || 0;
    const tipAmount = Number(order.tip_amount) || 0;
    return {
      shippingCharge: Math.round(shippingCharge * 100) / 100,
      tipAmount: Math.round(tipAmount * 100) / 100,
      deliveryFeeTax: Math.round(deliveryFeeTax * 100) / 100
    };
  }

  static roleDto(role: Role): RoleResponseDto {
    return {
      id: role.id,
      name: role.name,
      description: role.description ?? '',
      status: role.status,
      permissions: role.permissions ?? {},
    };
  }

  static roleDtoArray(roles: Role[]): RoleResponseDto[] {
    return roles.map((role) => this.roleDto(role));
  }

  static userDto(user: User): UserResponseDto {
    if (!user.roles?.length) {
      throw new Error('User must have at least one role');
    }

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      phone_number: user.phone_number,
      role: this.roleDto(user.roles[0]),
      stores: this.storeBasicDtoArray(
        (user.stores ?? [])
          .map((userStore) => userStore.store)
          .filter((store) => store !== undefined && store !== null),
      ),
      status: user.status,
      last_login_at: user.last_login_at
    };
  }

  static userDtoArray(users: User[]): UserResponseDto[] {
    return users.map((user) => this.userDto(user));
  }

  static productAddonDto(productAddon: ProductAddon): ProductAddonResponseDto {
    return {
      id: productAddon.id,
      fid: productAddon.fid,
      is_default: productAddon.is_default,
      product_id: productAddon.product.id,
      addon: this.productPriceDto(productAddon.addon),
    };
  }
}
