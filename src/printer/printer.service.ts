import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { ResponseDto } from '../shared/response.dto';
import { Invoice } from '../invoices/entities/invoice.entity';
import { Order } from '../orders/entities/order.entity';
import { Store } from '../stores/entities/store.entity';
import { exec } from 'child_process';
import { writeFile, unlink } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import * as os from 'os';
 
interface PrinterConfig {
  id: string;
  name: string;
  interface: string;
  /**
   * 'system' = OS-registered printer (USB / LAN with driver installed).
   *            Printed via PowerShell Out-Printer (Windows) or CUPS lp (Linux/Mac).
   * 'direct' = Raw interface printer (reserved for future TCP/WiFi/Bluetooth support).
   */
  source: 'system' | 'direct';
}
 
@Injectable()
export class PrinterService {
  constructor(
    @InjectRepository(Invoice)
    private readonly invoiceRepository: Repository<Invoice>,
    private readonly configService: ConfigService,
  ) {}

  // ── Shell helper ──────────────────────────────────────────────────────────

  private execAsync(
    cmd: string,
  ): Promise<{ stdout: string; stderr: string; code: number }> {
    return new Promise((resolve) => {
      exec(cmd, (err, stdout, stderr) => {
        resolve({ stdout, stderr, code: err?.code ?? 0 });
      });
    });
  }

  // ── System printer detection (USB + LAN — requires driver / CUPS) ───────────

  private async detectSystemPrinters(): Promise<string[]> {
    const platform = os.platform();

    if (platform === 'win32') {
      const { stdout, code } = await this.execAsync(
        'powershell -Command "Get-Printer | Select-Object -ExpandProperty Name"',
      );
      if (code !== 0 || !stdout) return [];
      return stdout.split('\n').map((n) => n.trim()).filter(Boolean);
    }

    // Linux / macOS — CUPS
    const { stdout, code } = await this.execAsync('lpstat -p 2>/dev/null');
    if (code !== 0 || !stdout) return [];
    return stdout
      .split('\n')
      .filter((line) => line.startsWith('printer'))
      .map((line) => line.split(' ')[1])
      .filter(Boolean);
  }

  private async getConfiguredPrinters(): Promise<PrinterConfig[]> {
    const names = await this.detectSystemPrinters();
    return names.map((name) => ({
      id: name,
      name,
      interface: name,
      source: 'system' as const,
    }));
  }

  // ── Connectivity check ────────────────────────────────────────────────────

  private async isPrinterReady(printer: PrinterConfig): Promise<boolean> {
    try {
      if (os.platform() === 'win32') {
        // PowerShell returns PrinterStatus as a string: "Normal", "Offline", "Error", etc.
        const escaped = printer.name.replace(/'/g, "''");
        const { stdout, code } = await this.execAsync(
          `powershell -Command "Get-Printer -Name '${escaped}' | Select-Object -ExpandProperty PrinterStatus"`,
        );
        if (code !== 0 || !stdout.trim()) return false;
        const status = stdout.trim().replace(/\r/g, '').toLowerCase();
        // Treat anything that isn't explicitly offline/error/unavailable as ready
        return (
          status.length > 0 &&
          !status.includes('offline') &&
          !status.includes('error') &&
          status !== 'notavailable' &&
          status !== 'unknown'
        );
      }
      // Linux / macOS — check CUPS status
      const { stdout } = await this.execAsync(
        `lpstat -p "${printer.name}" 2>/dev/null`,
      );
      return stdout.includes(' is idle') || stdout.includes(' now printing');
    } catch {
      return false;
    }
  }

  // ── List printers — GET /printers ─────────────────────────────────────────

  async listPrinters(): Promise<ResponseDto<any>> {
    const printers = await this.getConfiguredPrinters();

    if (!printers.length) {
      return ResponseDto.errorResponse(
        'No printers found. Please connect a printer and install its driver.',
        404,
        { printers: [] },
      );
    }

    const results = await Promise.all(
      printers.map(async (p) => ({
        id: p.id,
        name: p.name,
        connected: await this.isPrinterReady(p),
      })),
    );

    console.log('[PrinterService] Printers:', results);

    return ResponseDto.successResponse('Printers retrieved successfully', {
      printers: results,
    });
  }

  // ── Platform-specific print dispatch ─────────────────────────────────────

  private async dispatchPrintJob(
    printer: PrinterConfig,
    lines: string[],
    copies: number,
  ): Promise<void> {
    if (os.platform() === 'win32') {
      await this.printViaWindows(printer.name, lines, copies);
      return;
    }
    // Linux / macOS — CUPS
    await this.printViaCups(printer.name, lines, copies);
  }

  // ── Receipt content builder ───────────────────────────────────────────────

  private buildReceiptLines(invoice: Invoice): string[] {
  const lines: string[] = [];

  const order = invoice.order as Order;
  const store = (order && (order as any).store) as Store | undefined;

  const width =
    this.configService.get<number>('THERMAL_PRINTER_WIDTH') ?? 32;

  const separator = ''.padEnd(width, '-');

  const center = (text: string) => {
    const trimmed = text.trim();
    if (trimmed.length >= width) return trimmed;
    const leftPad = Math.floor((width - trimmed.length) / 2);
    return ''.padStart(leftPad) + trimmed;
  };

  const wrapText = (text: string, maxWidth: number): string[] => {
    if (!text) return [''];
    const words = text.split(' ');
    const wrapped: string[] = [];
    let current = '';
    for (const word of words) {
      const next = current ? `${current} ${word}` : word;
      if (next.length > maxWidth) {
        if (current) { wrapped.push(current); current = word; }
        else {
          for (let i = 0; i < word.length; i += maxWidth) {
            wrapped.push(word.slice(i, i + maxWidth));
          }
          current = '';
        }
      } else { current = next; }
    }
    if (current) wrapped.push(current);
    return wrapped.length ? wrapped : [''];
  };

  // Wrap long text then center each resulting line
  const centerWrap = (text: string): void =>
    wrapText(text, width).forEach((l) => lines.push(center(l)));

  // ─── Brand + Order ID ────────────────────────────────────────────────────
  lines.push(center('TAZTY'));
  lines.push('');
  if (order.order_code) lines.push(center(order.order_code));
  lines.push('');

  // ─── Store Info ───────────────────────────────────────────────────────────
  if (store?.name) centerWrap(store.name.toUpperCase());

  const storeAddress = (store as any)?.address;
  // Support both address_line_1 (flat invoice API) and address1 (nested entity)
  const addrLine = [
    storeAddress?.address_line_1 || storeAddress?.address1,
    storeAddress?.address_line_2 || storeAddress?.address2,
    storeAddress?.address_line_3 || storeAddress?.address3,
  ].filter(Boolean).join(', ');
  if (addrLine) centerWrap(addrLine);

  const cityState = [storeAddress?.city, storeAddress?.state]
    .filter(Boolean).join(', ');
  if (cityState) centerWrap(cityState);

  lines.push(separator);

  // ─── Order Details ────────────────────────────────────────────────────────
  const customer = (order as any).customer;
  if (customer?.name) {
    wrapText(`Customer: ${customer.name}`, width).forEach((l) => lines.push(l));
  }

  const dateLine = new Date(order.created_at).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  wrapText(`Date: ${dateLine}`, width).forEach((l) => lines.push(l));

  const prepRaw =
    order.preparation_time ||
    (order as any).preparationTime ||
    '';
  if (prepRaw) {
    const isoMatch = String(prepRaw).match(/PT(\d+)M/i);
    if (isoMatch) {
      wrapText(`Prep Time: ${isoMatch[1]} mins`, width).forEach((l) => lines.push(l));
    } else if (!isNaN(Number(prepRaw)) && Number(prepRaw) > 0) {
      wrapText(`Prep Time: ${Number(prepRaw)} mins`, width).forEach((l) => lines.push(l));
    }
  }

  lines.push(separator);

  // ─── Invoice Items ────────────────────────────────────────────────────────
  const rawItems = (invoice as any).invoice_items || [];

  // ✅ Pull name & product_id from nested order_item when not on invoice_item directly
  const mappedItems = (Array.isArray(rawItems) ? rawItems : []).map(
    (it: any) => ({
      product_id:
        it.product_id ??
        it?.order_item?.product_id ??
        it?.product?.id ??
        it?.id ??
        '',
      product_name:
        it.product_name ??
        it?.order_item?.product_name ??
        it?.order_item?.name ??
        it.name ??
        it?.product?.name ??
        'Item',
      quantity:
        it.quantity ??
        it?.order_item?.quantity ??
        it.qty ??
        1,
      addons:
        it.addons ??
        it?.order_item?.addons ??
        [],
    }),
  );

  // ─── Group base items and addons ──────────────────────────────────────────
  const baseProductsMap = new Map<string, any>();
  mappedItems.forEach((item: any) => {
    const id = String(item.product_id);
    if (id.startsWith('a-')) {
      const match = id.match(/a-(\d+)-(\d+)/);
      if (match && match[1]) {
        const baseId = match[1];
        const base = mappedItems.find(
          (bp: any) => String(bp.product_id) === baseId,
        );
        if (base) {
          if (!baseProductsMap.has(base.product_id)) {
            baseProductsMap.set(base.product_id, { ...base, addons: [] });
          }
          baseProductsMap.get(base.product_id).addons.push(item);
        } else {
          baseProductsMap.set(item.product_id, { ...item, addons: [] });
        }
      } else {
        baseProductsMap.set(item.product_id, { ...item, addons: [] });
      }
    } else {
      if (!baseProductsMap.has(item.product_id)) {
        baseProductsMap.set(item.product_id, { ...item, addons: [] });
      }
    }
  });
  const groupedDisplayItems = Array.from(baseProductsMap.values());

  // ─── Items — "qty x Item Name" format ────────────────────────────────────
  let totalItems = 0;
  groupedDisplayItems.forEach((item: any) => {
    const name = item.product_name || 'Item';
    const qty = item.quantity || 1;
    // Wrap the full "N x Item Name" line at print width
    wrapText(`${qty} x ${name}`, width).forEach((l) => lines.push(l));
    totalItems += qty;

    if (item.addons && item.addons.length) {
      item.addons.forEach((addon: any) => {
        const aName = addon.product_name || 'Addon';
        wrapText(`  + ${aName}`, width).forEach((l) => lines.push(l));
      });
    }
  });

  lines.push(separator);
  lines.push(`Total Items: ${totalItems}`);

  lines.push(separator);

  // ─── Instructions ─────────────────────────────────────────────────────────
  const orderNotes = (
    (order as any).instructions ??
    (order as any).notes ??
    ''
  ).toString().trim();
  if (orderNotes) {
    lines.push('Instructions:');
    wrapText(orderNotes, width).forEach((l) => lines.push(l));
  }

  // ─── Thank You ────────────────────────────────────────────────────────────
  lines.push('');
  lines.push(center('THANK YOU!'));
  lines.push('');

  // ─── Console preview ──────────────────────────────────────────────────────
  console.log(
    '\n[PrinterService] ══════════ KOT PRINT PREVIEW ══════════\n' +
    lines.join('\n') +
    '\n[PrinterService] ══════════════════════════════════════\n',
  );

  return lines;
}
 
  // ── CUPS helpers (Linux / macOS) ──────────────────────────────────────────

  private async isCupsPrinterInError(printerName: string): Promise<boolean> {
    const { stdout } = await this.execAsync('lpstat -e 2>/dev/null');
    return stdout
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .includes(printerName);
  }
 
  private async printViaCups(
    printerName: string,
    lines: string[],
    copies: number,
  ): Promise<number> {
    // 1. Pre-flight: printer must not be in error state
    const inError = await this.isCupsPrinterInError(printerName);
    if (inError) {
      throw new Error(
        `Printer "${printerName}" is in an error state. ` +
          `Check the printer connection, power, and driver, then try again.`,
      );
    }
 
    // 2. Write receipt text to a temp file
    const text = lines.join('\n') + '\n';
    const tmpFile = join(
      tmpdir(),
      `receipt_${Date.now()}_${Math.random().toString(36).slice(2)}.txt`,
    );
    await writeFile(tmpFile, text, 'utf8');
 
    // 3. Submit job via lp, parse the returned job ID
    const { stdout, stderr, code } = await this.execAsync(
      `lp -d ${printerName} -n ${copies} -o job-sheets=none "${tmpFile}"`,
    );
    unlink(tmpFile).catch(() => {});
 
    if (code !== 0) {
      throw new Error(stderr || `lp exited with code ${code}`);
    }
 
    // stdout: "request id is LBP2900-7 (1 file(s))"
    const match = stdout.match(/request id is [^-]+-(\d+)/i);
    const jobId = match ? parseInt(match[1], 10) : null;
 
    console.log(
      `[PrinterService] Submitted CUPS job #${jobId ?? '?'} to "${printerName}"`,
    );
 
    // 4. Poll up to 6 seconds to confirm the job moved out of pending/held state
    //    and that the printer hasn't transitioned to error
    if (jobId !== null) {
      const deadline = Date.now() + 6000;
      while (Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 800));
 
        // If printer enters error state after submission, fail fast
        const nowError = await this.isCupsPrinterInError(printerName);
        if (nowError) {
          throw new Error(
            `Printer "${printerName}" entered an error state while processing job #${jobId}. ` +
              `The job was accepted by CUPS but the printer could not print it. ` +
              `Check drivers and printer hardware.`,
          );
        }
 
        // Check if job has completed
        const { stdout: done } = await this.execAsync(
          `lpstat -W completed 2>/dev/null`,
        );
        const jobDone = done
          .split('\n')
          .some((l) => l.includes(`-${jobId} `));
        if (jobDone) {
          console.log(
            `[PrinterService] Job #${jobId} completed on "${printerName}"`,
          );
          return jobId;
        }
      }
 
      // After timeout, do a final error-state check
      const finalError = await this.isCupsPrinterInError(printerName);
      if (finalError) {
        throw new Error(
          `Printer "${printerName}" is in error state after job #${jobId} was submitted. ` +
            `The job may not have printed. Verify drivers and hardware.`,
        );
      }
 
      // Job still not in "completed" but printer is not in error — it may still
      // be spooling (e.g. large document). Log a warning and return.
      console.warn(
        `[PrinterService] Job #${jobId} not yet confirmed completed within 6 s ` +
          `— treating as dispatched.`,
      );
    }
 
    return jobId ?? 0;
  }
 
  // ── Windows helper ────────────────────────────────────────────────────────

  private async printViaWindows(
    printerName: string,
    lines: string[],
    copies: number,
  ): Promise<void> {
    const text = lines.join('\n') + '\n';
    const tmpFile = join(
      tmpdir(),
      `receipt_${Date.now()}_${Math.random().toString(36).slice(2)}.txt`,
    );
    await writeFile(tmpFile, text, 'utf8');
 
    const escapedPrinter = printerName.replace(/'/g, "''");
    const escapedPath = tmpFile.replace(/'/g, "''");
 
    try {
      for (let i = 0; i < copies; i++) {
        const { stderr, code } = await this.execAsync(
          `powershell -Command "Get-Content -Raw '${escapedPath}' | Out-Printer -Name '${escapedPrinter}'"`,
        );
        if (code !== 0) {
          throw new Error(
            stderr ||
              `Out-Printer exited with code ${code} for printer "${printerName}"`,
          );
        }
      }
    } finally {
      unlink(tmpFile).catch(() => {});
    }
  }
 
  // ── Test print — POST /printers/test ─────────────────────────────────────

  async testPrint(printerId: string): Promise<ResponseDto<any>> {
    const allPrinters = await this.getConfiguredPrinters();

    if (!allPrinters.length) {
      return ResponseDto.errorResponse(
        'No printers connected. Please check printer settings.',
        404,
      );
    }

    const printer = allPrinters.find((p) => p.id === printerId);
    if (!printer) {
      return ResponseDto.errorResponse(
        `Printer "${printerId}" not found. Please reconnect the printer or select a different one.`,
        404,
      );
    }

    const width = this.configService.get<number>('THERMAL_PRINTER_WIDTH') ?? 32;
    const sep = ''.padEnd(width, '-');
    const center = (text: string) => {
      const t = text.trim();
      const pad = Math.max(0, Math.floor((width - t.length) / 2));
      return ''.padStart(pad) + t;
    };

    const lines = [
      sep,
      center('TAZTY'),
      center('TEST PRINT'),
      sep,
      center('Printer is working correctly'),
      sep,
    ];

    try {
      await this.dispatchPrintJob(printer, lines, 1);
      return ResponseDto.successResponse('Test print sent successfully', {
        printer: { id: printer.id, name: printer.name },
      });
    } catch (err: any) {
      return ResponseDto.errorResponse(
        `Printer not connected. ${err?.message || 'Unable to reach printer.'}`,
        503,
      );
    }
  }

  // ── Print invoice — POST /printers/print-invoice ─────────────────────────

  async printInvoice(
    invoiceId: number,
    copies: number,
    printerId: string,
  ): Promise<ResponseDto<any>> {
    if (!printerId?.trim()) {
      return ResponseDto.errorResponse(
        'Printer not connected. Please select a printer from the printer settings.',
        400,
      );
    }

    const allPrinters = await this.getConfiguredPrinters();
    if (!allPrinters.length) {
      return ResponseDto.errorResponse(
        'No printers connected. Please check printer settings.',
        404,
      );
    }

    const specifiedPrinter = allPrinters.find((p) => p.id === printerId);
    if (!specifiedPrinter) {
      return ResponseDto.errorResponse(
        `Printer "${printerId}" not found. Please reconnect the printer or select a different one.`,
        404,
      );
    }

    const invoice = await this.invoiceRepository.findOne({
      where: { id: invoiceId },
      relations: [
        'order',
        'order.customer',
        'order.store',
        'order.store.address',
        'invoice_items',
        'invoice_items.order_item',
      ],
    });
    if (!invoice) {
      return ResponseDto.errorResponse('Invoice not found', 404);
    }

    const safeCopies = Math.min(Math.max(copies || 1, 1), 10);
    const lines = this.buildReceiptLines(invoice);

    // Specified printer first, then others as fallback
    const orderedPrinters = [
      specifiedPrinter,
      ...allPrinters.filter((p) => p.id !== printerId),
    ];

    let lastError: Error | null = null;

    for (const printer of orderedPrinters) {
      const isFallback = printer.id !== printerId;
      if (isFallback) {
        console.warn(
          `[PrinterService] Primary "${printerId}" failed — trying fallback "${printer.name}"`,
        );
      }

      try {
        await this.dispatchPrintJob(printer, lines, safeCopies);
        return ResponseDto.successResponse('Print job sent successfully', {
          printer: { id: printer.id, name: printer.name },
          copies: safeCopies,
          invoiceId,
          ...(isFallback && { fallback: true }),
        });
      } catch (err: any) {
        console.error(
          `[PrinterService] Failed on "${printer.name}": ${err?.message}`,
        );
        lastError = err;
      }
    }

    return ResponseDto.errorResponse(
      `Printer not connected. ${lastError?.message || 'Unable to reach any printer.'}`,
      503,
    );
  }
}
 