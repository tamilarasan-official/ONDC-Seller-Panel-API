import * as XLSX from 'xlsx-js-style';
import { Readable } from 'stream';

interface ErrorInfo {
  row: number;
  errors: { [key: string]: string };
  rowData: any;
}

export class ExcelErrorHandler {
  /**
   * Format error message in multiline format
   */
  static formatErrorMessage(errors: { [key: string]: string }): string {
    return Object.entries(errors)
      .map(([field, message]) => `${field}: ${message}`)
      .join('\n');
  }

  /**
   * Generate error summary Excel file
   */
  static generateErrorSummaryExcel(
    catalogData: any[],
    errors: ErrorInfo[],
    storeId: number,
    storeName?: string,
  ): Buffer {
    const workbook = XLSX.utils.book_new();

    // Create Error Summary Sheet
    const summaryData = [
      ['F&B Bulk Upload Error Summary'],
      [],
      ['Total Rows', catalogData.length],
      ['Valid Rows', catalogData.length - errors.length],
      ['Error Rows', errors.length],
      ['Error Rate', `${((errors.length / catalogData.length) * 100).toFixed(2)}%`],
      [],
      ['Generated At', new Date().toISOString()],
      ['Store ID', storeId],
      ['Store Name', storeName || `Store ${storeId}`],
    ];

    const summarySheet = XLSX.utils.aoa_to_sheet(summaryData);

    // Style summary sheet
    const summaryHeaderStyle = {
      fill: { patternType: 'solid', fgColor: { rgb: 'FF0000' } }, // Red
      font: { color: { rgb: 'FFFFFF' }, bold: true, sz: 14 },
      alignment: { horizontal: 'center', vertical: 'center' },
    };

    const summaryLabelStyle = {
      fill: { patternType: 'solid', fgColor: { rgb: 'F2F2F2' } }, // Light gray
      font: { bold: true },
      alignment: { vertical: 'center' },
    };

    // Apply header style to first row
    if (!summarySheet['!ref']) {
      summarySheet['!ref'] = 'A1:B10';
    }
    summarySheet['A1'].s = summaryHeaderStyle;
    summarySheet['A1'].v = 'F&B Bulk Upload Error Summary';

    // Apply label style to first column
    for (let i = 3; i <= 9; i++) {
      const cellRef = XLSX.utils.encode_cell({ r: i - 1, c: 0 });
      if (summarySheet[cellRef]) {
        summarySheet[cellRef].s = summaryLabelStyle;
      }
    }

    // Set column widths
    summarySheet['!cols'] = [
      { wch: 20 }, // Column A
      { wch: 30 }, // Column B
    ];

    XLSX.utils.book_append_sheet(workbook, summarySheet, 'Error Summary');

    // Create Error Details Sheet
    const errorDetailsData: any[] = [];

    // Header row
    const headers = [
      'Row Number',
      'Product Code',
      'Product Name',
      'Description',
      'Product Category',
      'Product Sub Category',
      'MRP',
      'GST Percentage',
      'Food Type',
      'Error Details',
    ];

    errorDetailsData.push(headers);

    // Error rows
    for (const error of errors) {
      const row = error.rowData;
      const errorMessage = this.formatErrorMessage(error.errors);

      errorDetailsData.push([
        error.row, // Excel row number (1-indexed, but we show actual row)
        row['productcode'] || '',
        row['productname'] || '',
        row['description'] || '',
        row['productcategory'] || '',
        row['productsubcategory'] || '',
        row['mrp'] || '',
        row['gst_percentage'] || '',
        row['foodtype'] || '',
        errorMessage, // Multiline error message
      ]);
    }

    const errorDetailsSheet = XLSX.utils.aoa_to_sheet(errorDetailsData);

    // Style error details sheet
    const headerStyle = {
      fill: { patternType: 'solid', fgColor: { rgb: 'DC3545' } }, // Red
      font: { color: { rgb: 'FFFFFF' }, bold: true },
      alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
      border: {
        top: { style: 'thin', color: { rgb: '000000' } },
        bottom: { style: 'thin', color: { rgb: '000000' } },
        left: { style: 'thin', color: { rgb: '000000' } },
        right: { style: 'thin', color: { rgb: '000000' } },
      },
    };

    const errorRowStyle = {
      fill: { patternType: 'solid', fgColor: { rgb: 'FFE6E6' } }, // Light red
      alignment: { vertical: 'top', wrapText: true },
      border: {
        top: { style: 'thin', color: { rgb: 'CCCCCC' } },
        bottom: { style: 'thin', color: { rgb: 'CCCCCC' } },
        left: { style: 'thin', color: { rgb: 'CCCCCC' } },
        right: { style: 'thin', color: { rgb: 'CCCCCC' } },
      },
    };

    const errorCellStyle = {
      fill: { patternType: 'solid', fgColor: { rgb: 'FFCCCC' } }, // Darker red for error column
      font: { color: { rgb: 'CC0000' }, bold: true },
      alignment: { vertical: 'top', wrapText: true },
    };

    // Apply header style
    const range = XLSX.utils.decode_range(errorDetailsSheet['!ref'] || 'A1:J1');
    for (let C = range.s.c; C <= range.e.c; C++) {
      const cellRef = XLSX.utils.encode_cell({ r: 0, c: C });
      if (errorDetailsSheet[cellRef]) {
        errorDetailsSheet[cellRef].s = headerStyle;
      }
    }

    // Apply error row styles
    for (let R = 1; R <= errors.length; R++) {
      for (let C = 0; C <= range.e.c; C++) {
        const cellRef = XLSX.utils.encode_cell({ r: R, c: C });
        if (errorDetailsSheet[cellRef]) {
          if (C === 9) {
            // Error Details column (index 9)
            errorDetailsSheet[cellRef].s = errorCellStyle;
          } else {
            errorDetailsSheet[cellRef].s = errorRowStyle;
          }
        }
      }
    }

    // Set column widths
    errorDetailsSheet['!cols'] = [
      { wch: 12 }, // Row Number
      { wch: 15 }, // Product Code
      { wch: 25 }, // Product Name
      { wch: 30 }, // Description
      { wch: 20 }, // Product Category
      { wch: 20 }, // Product Sub Category
      { wch: 10 }, // MRP
      { wch: 12 }, // GST Percentage
      { wch: 12 }, // Food Type
      { wch: 50 }, // Error Details (wider for multiline)
    ];

    // Set row heights for error rows (to accommodate multiline text)
    if (!errorDetailsSheet['!rows']) {
      errorDetailsSheet['!rows'] = [];
    }
    // Header row
    errorDetailsSheet['!rows'][0] = { hpt: 30 };
    // Error rows - auto height for multiline
    for (let R = 1; R <= errors.length; R++) {
      errorDetailsSheet['!rows'][R] = { hpt: undefined }; // Auto height
    }

    XLSX.utils.book_append_sheet(workbook, errorDetailsSheet, 'Error Details');

    // Generate buffer
    const buffer = XLSX.write(workbook, {
      type: 'buffer',
      bookType: 'xlsx',
      cellStyles: true,
    });

    return buffer;
  }
}

