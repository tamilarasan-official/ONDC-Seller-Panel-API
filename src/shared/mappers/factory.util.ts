import { Category } from 'src/category/entities/category.entity';
import { CategoryViewResponseDto } from 'src/category/dto/response/category-response.dto';
import { StoreListResponseDto } from 'src/stores/dto/response/store-response.dto';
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
import { OrderDetail } from 'src/orders/entities/order-detail.entity';
import { CustomerBillingAddress } from 'src/customers/entities/customer-billing-address.entity';
import { CustomerShippingAddress } from 'src/customers/entities/customer-shipping-address.entity';
import { Product } from 'src/products/entities/product.entity';
import { ProductCategory } from 'src/product-categories/entities/product-category.entity';
import { SubCategoryResponseDto } from 'src/product-categories/dto/response/subcategory-response.dto';
import { ProductIdResponseDto, ProductListResponseDto } from 'src/products/dto/response/product-response.dto';
import { CustomizationCategory } from 'src/customization-categories/entities/customization-category.entity';
import { CustomizationCategoryConfigResponseDto, CustomizationCategoryResponseDto } from 'src/customization-categories/dto/response/customization-category-response.dto';
import { CustomizationCategoryConfig } from 'src/customization-categories/entities/customization-category-config.entity';

export class DtoFactory {
  static storeListDto(store: Store): StoreListResponseDto {
    const dto = new StoreListResponseDto();
    dto.id = store.id;
    dto.name = store.name;
    dto.logo = store.logo;
    dto.city = store.address?.city;
    dto.phone_number = store.address?.phone_number;
    dto.email = store.address?.email;
    dto.status = store.status;
    dto.category = this.categoryListDto(store.category);

    return dto;
  }

  static storeListDtoArray(stores: Store[]): StoreListResponseDto[] {
    return stores.map((store) => this.storeListDto(store));
  }

  static productListDto(product: Product): ProductListResponseDto {
    return {
      id: product.id,
      name: product.name,
      thumbnail_image: product.thumbnail_image,
      original_price: product.original_price,
      price: product.price,
      category: this.subCategoryListDto(product.category),
      stock: 1,
      status: product.status,
    };
  }

  static productListDtoArray(products: Product[]): ProductListResponseDto[] {
    return products.map((product) => this.productListDto(product));
  }

  static productIdDto(product: Product): ProductIdResponseDto {
    return {
      id: product.id,
    };
  }

  static subCategoryListDto(subCategory: ProductCategory): SubCategoryResponseDto {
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
      email: customer.email,
      phone: customer.phone,
      billing_address: this.customerBillingAddressDto(customer.billing_address),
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
    };
  }

  static orderListDto(order: Order): OrderListResponseDto {
    return {
      id: order.id,
      order_date: order.created_at,
      total_amount: order.total_amount,
      status: order.status,
      payment_method: order.payment_method,
      customer: this.customerListDto(order.customer),
    };
  }

  static orderListDtoArray(orders: Order[]): OrderListResponseDto[] {
    return orders.map((order) => this.orderListDto(order));
  }

  static orderItemDto(orderItem: OrderDetail): OrderItemResponseDto {

    const productDto = this.productIdDto(orderItem.product);

    return {
      id: orderItem.id,
      product_id: productDto.id,
      product_name: orderItem.product_name,
      quantity: orderItem.quantity,
      original_price: orderItem.original_price,
      price: orderItem.price,
      discount: orderItem.discount,
      gst_price: orderItem.gst_price,
      gst_percentage: orderItem.gst_percentage,
      is_gst_inclusive: orderItem.is_gst_inclusive,
      total_price: orderItem.total_price,
      billed_quantity: orderItem.billed_quantity,
      cancelled_quantity: orderItem.cancelled_quantity,
      returned_quantity: orderItem.returned_quantity,
    };
  }

  static orderItemDtoArray(orderItems: OrderDetail[]): OrderItemResponseDto[] {
    return orderItems.map((orderItem) => this.orderItemDto(orderItem));
  }

  static orderDto(order: Order): OrderResponseDto {
    return {
      id: order.id,
      order_code: order.order_code,
      order_date: order.created_at,
      status: order.status,
      customer: this.customerListDto(order.customer),
      store_data: order.store_data,
      order_through: order.order_through,
      delivery_type: order.delivery_type,
      payment_status: order.payment_status,
      payment_method: order.payment_method,
      external_order_id: order.external_order_id,
      tax_amount: order.tax_amount,
      discount_amount: order.discount_amount,
      sub_total: order.sub_total,
      shipping_charge: order.shipping_charge,
      cgst: order.cgst,
      sgst: order.sgst,
      igst: order.igst,
      total_amount: order.total_amount,
      order_items: this.orderItemDtoArray(order.order_details),
      shipping_address: this.customerShippingAddressDto(order.shipping_address),
    };
  }

  static customizationCategoryConfigDto(customizationCategoryConfig: CustomizationCategoryConfig): CustomizationCategoryConfigResponseDto
  {
    return {
      id: customizationCategoryConfig.id,
      field_type: Number(customizationCategoryConfig.field_type),
      minimum: customizationCategoryConfig.minimum,
      maximum: customizationCategoryConfig.maximum,
      sequence: customizationCategoryConfig.sequence,
    };
  }

  static customizationCategoryListDto(customizationCategory: CustomizationCategory): CustomizationCategoryResponseDto {
    const customizationCategoryConfig = this.customizationCategoryConfigDto(customizationCategory.config);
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

  static customizationCategoryListDtoArray(customizationCategories: CustomizationCategory[]): CustomizationCategoryResponseDto[] {
    return customizationCategories.map((customizationCategory) => this.customizationCategoryListDto(customizationCategory));
  }
}
