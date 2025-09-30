// src/pdf/pdf.service.ts
import fs from "node:fs";
import path from "node:path";
import Handlebars from "handlebars";
import puppeteer, { Browser, PDFOptions } from "puppeteer";

export interface InvoiceItem {
  description: string;
  qty: number;
  price: number;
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

export class PdfService {
  private templateCache = new Map<string, Handlebars.TemplateDelegate>();

  constructor(
    private readonly templatesDir = path.resolve(process.cwd(), "src", "templates")
  ) {
    this.registerHelpers();
  }

  /**
   * Render a Handlebars template with data to an HTML string.
   */
  private async renderTemplate(
    templateName: string,
    data: Record<string, any>
  ): Promise<string> {
    const filePath = path.join(this.templatesDir, `${templateName}.hbs`);

    let tpl = this.templateCache.get(filePath);
    if (!tpl) {
      const raw = await fs.promises.readFile(filePath, "utf8");
      tpl = Handlebars.compile(raw, { noEscape: true });
      this.templateCache.set(filePath, tpl);
    }
    return tpl(data);
  }

  /**
   * Generate a PDF buffer (or save to disk if outputPath is provided).
   */
  async generatePdfFromTemplate(
    templateName: string,
    data: InvoiceData,
    pdfOptions?: PDFOptions,
    outputPath?: string
  ): Promise<Buffer> {
    const html = await this.renderTemplate(templateName, data);

    const browser = await this.launchBrowser();
    try {
      const page = await browser.newPage();

      // If you reference external assets, set a base URL:
      // await page.goto('file://' + path.join(this.templatesDir, 'dummy.html'));
      await page.setContent(html, { waitUntil: "networkidle0" });

      const defaultOptions: PDFOptions = {
        printBackground: true,
        format: "A4",
        margin: {
          top: "16mm",
          right: "12mm",
          bottom: "16mm",
          left: "12mm",
        },
        ...pdfOptions,
      };

      const pdfData = await page.pdf(defaultOptions);
      const buffer = Buffer.from(pdfData);

      if (outputPath) {
        await fs.promises.mkdir(path.dirname(outputPath), { recursive: true });
        await fs.promises.writeFile(outputPath, buffer);
      }

      await page.close();
      return buffer;
    } finally {
      await browser.close();
    }
  }

  private async launchBrowser(): Promise<Browser> {
    return puppeteer.launch({
      headless: true,
      // Necessary on many servers/containers:
      args: ["--no-sandbox", "--disable-setuid-sandbox"],
    });
  }

  /**
   * Handlebars helpers (numbers, dates, currency, math).
   * Add or tweak as needed.
   */
  private registerHelpers() {
    if ((Handlebars as any).__pdfHelpersRegistered) return;
    (Handlebars as any).__pdfHelpersRegistered = true;

    Handlebars.registerHelper('calcTotal', function (price: number, qty: number) {
        return (price * qty).toFixed(2);
      });

    // Handlebars.registerHelper("inc", (v: any) => Number(v) + 1);

    // Handlebars.registerHelper("currency", function (this: any, value: any, options: any) {
    //   const ctx = options.data.root as InvoiceData;
    //   const symbol = ctx.currency === "INR" || !ctx.currency ? "₹" : ctx.currency + " ";
    //   const num = Number(value || 0);
    //   return symbol + num.toFixed(2);
    // });

    // Handlebars.registerHelper("calcAmount", (qty: any, price: any) => {
    //   const q = Number(qty || 0);
    //   const p = Number(price || 0);
    //   return (q * p).toFixed(2);
    // });

    // Handlebars.registerHelper("formatDate", (date: any, fmt: string) => {
    //   const d = new Date(date);
    //   // Minimal formatter (avoid extra deps). Expand if you like.
    //   const pad = (n: number) => (n < 10 ? "0" + n : n);
    //   const day = pad(d.getDate());
    //   const monthShort = d.toLocaleString("en-US", { month: "short" });
    //   const year = d.getFullYear();
    //   if (fmt === "DD MMM YYYY") return `${day} ${monthShort} ${year}`;
    //   return d.toISOString();
    // });
  }
}
