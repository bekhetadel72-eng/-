/**
 * Utility functions for Arabic currency, numbers, dates, and Tafqeet
 */

export function formatCurrency(amount: number | undefined | null): string {
  if (amount === undefined || amount === null || isNaN(amount)) return '0.00 ج.م';
  return `${amount.toLocaleString('ar-EG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ج.م`;
}

export function formatCurrencyEn(amount: number | undefined | null): string {
  if (amount === undefined || amount === null || isNaN(amount)) return '0.00 EGP';
  return `${amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ج.م`;
}

export function formatDateArabic(dateStr: string): string {
  if (!dateStr) return '';
  try {
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10);
      const day = parseInt(parts[2], 10);
      const months = [
        'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
        'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
      ];
      return `${day} ${months[month - 1]} ${year}`;
    }
    return dateStr;
  } catch {
    return dateStr;
  }
}

export function getArabicMonthName(monthNumber: number): string {
  const months = [
    'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
    'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
  ];
  return months[monthNumber - 1] || `شهر ${monthNumber}`;
}

export interface DepositMaturityStatus {
  daysRemaining: number;
  monthsRemaining: number;
  isMatured: boolean;
  isUrgentAlert: boolean; // 30 days or less before maturity
  isApproaching: boolean; // 60 days or less
  statusText: string;
  badgeClass: string;
}

export function checkDepositMaturity(maturityDateStr: string, simulatedToday?: Date): DepositMaturityStatus {
  const today = simulatedToday || new Date();
  const maturity = new Date(maturityDateStr + 'T00:00:00');
  
  // Calculate difference in milliseconds
  const diffTime = maturity.getTime() - today.getTime();
  const daysRemaining = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  const monthsRemaining = +(daysRemaining / 30.44).toFixed(1);

  if (daysRemaining <= 0) {
    return {
      daysRemaining,
      monthsRemaining: 0,
      isMatured: true,
      isUrgentAlert: true,
      isApproaching: true,
      statusText: 'منتهية وتستحق التجديد أو الصرف الآن',
      badgeClass: 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
    };
  }

  if (daysRemaining <= 30) {
    return {
      daysRemaining,
      monthsRemaining,
      isMatured: false,
      isUrgentAlert: true,
      isApproaching: true,
      statusText: `تنبيه عاجل: تستحق خلال ${daysRemaining} يوماً (أقل من شهر)`,
      badgeClass: 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800 animate-pulse',
    };
  }

  if (daysRemaining <= 60) {
    return {
      daysRemaining,
      monthsRemaining,
      isMatured: false,
      isUrgentAlert: false,
      isApproaching: true,
      statusText: `تستحق خلال قرابة شهرين (${daysRemaining} يوماً)`,
      badgeClass: 'bg-yellow-50 text-yellow-800 border-yellow-200 dark:bg-yellow-950/40 dark:text-yellow-300 dark:border-yellow-800',
    };
  }

  return {
    daysRemaining,
    monthsRemaining,
    isMatured: false,
    isUrgentAlert: false,
    isApproaching: false,
    statusText: `سارية (متبقي ${monthsRemaining} شهر / ${daysRemaining} يوم)`,
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
  };
}

/**
 * Convert number to Egyptian Arabic words (Tafqeet) for receipts
 */
export function tafqeetArabic(amount: number): string {
  if (isNaN(amount) || amount === 0) return 'صفر جنيهاً مصرياً لا غير';

  const ones = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة'];
  const tens = ['', 'عشرة', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
  const teens = ['عشرة', 'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
  const hundreds = ['', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];

  function convertGroup(n: number): string {
    let result = '';
    const h = Math.floor(n / 100);
    const rest = n % 100;
    const t = Math.floor(rest / 10);
    const o = rest % 10;

    if (h > 0) {
      result += hundreds[h];
    }

    if (rest > 0) {
      if (h > 0) result += ' و ';
      if (rest >= 11 && rest <= 19) {
        result += teens[rest - 10];
      } else if (rest === 10) {
        result += 'عشرة';
      } else {
        if (o > 0 && t > 0) {
          result += ones[o] + ' و ' + tens[t];
        } else if (o > 0) {
          result += ones[o];
        } else if (t > 0) {
          result += tens[t];
        }
      }
    }
    return result;
  }

  const integerPart = Math.floor(amount);
  const decimalPart = Math.round((amount - integerPart) * 100);

  let finalWords = '';

  if (integerPart >= 1000000) {
    const millions = Math.floor(integerPart / 1000000);
    finalWords += (millions === 1 ? 'مليون' : millions === 2 ? 'مليونان' : convertGroup(millions) + ' ملايين') + ' و ';
  }

  const remAfterMillions = integerPart % 1000000;
  if (remAfterMillions >= 1000) {
    const thousands = Math.floor(remAfterMillions / 1000);
    if (thousands === 1) {
      finalWords += 'ألف';
    } else if (thousands === 2) {
      finalWords += 'ألفان';
    } else if (thousands >= 3 && thousands <= 10) {
      finalWords += convertGroup(thousands) + ' آلاف';
    } else {
      finalWords += convertGroup(thousands) + ' ألف';
    }
    const remAfterThousands = remAfterMillions % 1000;
    if (remAfterThousands > 0) {
      finalWords += ' و ' + convertGroup(remAfterThousands);
    }
  } else if (remAfterMillions > 0) {
    finalWords += convertGroup(remAfterMillions);
  }

  if (!finalWords) {
    finalWords = 'صفر';
  }

  let fullText = `فقط ${finalWords.trim()} جنيهاً مصرياً`;

  if (decimalPart > 0) {
    const piasterWords = convertGroup(decimalPart);
    fullText += ` و ${piasterWords} قرشاً`;
  }

  fullText += ' لا غير';

  return fullText;
}

/**
 * Universal CSV download with UTF-8 BOM for Arabic Excel compatibility
 */
export function downloadCSV(filename: string, rows: (string | number)[][]) {
  const processRow = (row: (string | number)[]) => {
    return row
      .map((val) => {
        if (val === null || val === undefined) return '""';
        const str = String(val).replace(/"/g, '""');
        return `"${str}"`;
      })
      .join(',');
  };

  const csvContent = '\uFEFF' + rows.map(processRow).join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
