import axios from 'axios';
import puppeteer, { Browser } from 'puppeteer';
import fs from 'fs';
import path from 'path';
import handlebars from 'handlebars';

export async function postToLogistics(
  path: string,
  payload?: any,
  file?: boolean,
): Promise<any> {
  try {
    const url = `${process.env.LOGISTICS_BASE_URL}${path}`;
    const axiosConfig: any = {
      headers: {
        'Content-Type': 'application/json',
      },
    };
    if (file) {
      axiosConfig.responseType = 'arraybuffer';
    }
    const response = await axios.post(url, payload, axiosConfig);
    return response.data;
  } catch (error: any) {
    console.error(
      'Axios Logistics Error:',
      error?.response?.data || error.message,
    );
    throw new Error(
      `Logistics API Error: ${error?.response?.data?.message || 'Request failed'}`,
    );
  }
}

export interface InvoiceData {
  store_logo?: string;
  store_name?: string;
  address: {
    address1?: string;
    address2?: string;
    address3?: string;
    pincode?: string;
  };
  gstin?: string;
  fssai?: string;
  sold_by?: string;
  bill_to: {
    address1?: string;
    address2?: string;
    address3?: string;
    city?: string;
    state?: string;
    pincode?: string;
  };
  ship_to: {
    address1?: string;
    address2?: string;
    address3?: string;
    city?: string;
    state?: string;
    pincode?: string;
  };
  customer_contact?: string;
  order_code: string;
  order_date: string;
  invoice_code: string;
  invoice_date: string;
  total_items: number;
  items: {
    sl_no: number;
    product: string;
    mrp: number;
    selling_price: number;
    quantity: number;
    total_amount: string;
  }[];
  payment_method: string;
  sub_total: number;
  cgst: number;
  sgst: number;
  delivery_charges: number;
  total: number;
  amount_in_words: string;
  canceled?: boolean;
  cancel_reason?: string | null;
  returned?: boolean;
  return_reason?: string;
  payment_status: string;
}

// Register helper once
handlebars.registerHelper('calcTotal', function (price: number, qty: number) {
  return (price * qty).toFixed(2);
});

let browserInstance: Browser | null = null;

export async function getBrowser(): Promise<Browser> {
  if (!browserInstance) {
    browserInstance = await puppeteer.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox'], // good for Docker/prod
    });

    process.on('exit', async () => {
      if (browserInstance) {
        await browserInstance.close();
      }
    });
  }
  return browserInstance;
}

export async function generateInvoicePdf(data: InvoiceData): Promise<string> {
  try {
    // 1. Load template
    const templatePath = path.join(__dirname, '..', '..', 'templates', 'invoice.hbs');
    const templateHtml = fs.readFileSync(templatePath, 'utf8');

    // 2. Compile with Handlebars
    const template = handlebars.compile(templateHtml);
    const html = template(data);

    // 3. Generate PDF with Puppeteer
    const browser = await getBrowser();
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'load' });

    const outputDir = path.join(__dirname, '..', '..', 'output');
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir);
    }

    const filename = `invoice-${data.invoice_code}.pdf`;
    const filePath = path.join(outputDir, filename);

    await page.pdf({ path: filePath, format: 'A4' });
    await page.close();

    console.log('Invoice PDF created at:', filePath);
    return filePath;
  } catch (error) {
    console.error('Failed to generate PDF:', error);
    throw error;
  }

}
