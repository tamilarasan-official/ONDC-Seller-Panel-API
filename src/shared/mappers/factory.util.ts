import { Category } from 'src/category/entities/category.entity';
import { CategoryViewResponseDto } from 'src/category/dto/response/category-response.dto';
import { StoreListResponseDto } from 'src/stores/dto/response/store-response.dto';
import { Store } from 'src/stores/entities/store.entity';
import { Customer } from 'src/customers/entities/customer.entity';
import { CustomerResponseDto } from 'src/customers/dto/response/customer-response.dto';
import { Order } from 'src/orders/entities/order.entity';
import { OrderListResponseDto } from 'src/orders/dto/response/order-response.dto';


export class DtoFactory {

  static storeListDto(store: Store): StoreListResponseDto
  {
    const dto =  new StoreListResponseDto();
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
    return stores.map(store => this.storeListDto(store));
  }

  static categoryListDto(category: Category): CategoryViewResponseDto
  {
    const dto = new CategoryViewResponseDto();
    dto.id = category.id;
    dto.name = category.name;
    dto.description = category.description;
    dto.icon = category.icon;
    
    return dto;
  }

  static customerListDto(customer: Customer): CustomerResponseDto
  {
    const dto = new CustomerResponseDto();
    dto.id = customer.id;
    dto.name = customer.name;
    dto.email = customer.email;
    dto.phone = customer.phone;
    
    return dto;
  }

  static orderListDto(order: Order): OrderListResponseDto
  {
    const dto = new OrderListResponseDto();
    dto.id = order.id;
    dto.order_date = order.created_at;
    dto.total_amount = order.total_amount;
    dto.status = order.status;
    dto.payment_method = order.payment_method;
    dto.customer = this.customerListDto(order.customer);

    return dto;
  }

    static orderListDtoArray(orders: Order[]): OrderListResponseDto[] {
        return orders.map(order => this.orderListDto(order));
    }
}
