export class InvoiceResponseDto {
    id: number;
    order_id: number;
    code: string;
    invoice_date: Date;
    type: string;
    status: string;
    sub_total: number;
    tax_amount: number;
    discount_amount: number;
    cgst: number;
    sgst: number;
    total_amount: number;
    return_reason?: string;
    cancel_reason?: string;
    items: InvoiceItemResponseDto[];
}

export class InvoiceItemResponseDto {
    id: number;
    invoice_id: number;
    order_item_id: number;
    product_id: number;
    product_name: string;
    quantity: number;
    original_price: number;
    price: number;
    discount: number;
    gst_percentage: number;
    is_gst_inclusive: boolean;
    total_price: number;
}

