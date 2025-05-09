import { CustomerResponseDto } from "src/customers/dto/response/customer-response.dto";

export class OrderListResponseDto {
    id: number;
    order_date: Date;
    total_amount: number;
    status: string;
    payment_method: string;
    customer: CustomerResponseDto;
}