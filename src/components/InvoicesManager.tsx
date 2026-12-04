import React, { useMemo, useRef, useState } from 'react';
import {
  Receipt,
  Plus,
  Search,
  Filter,
  Printer,
  Edit3,
  Trash2,
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileSpreadsheet,
  Upload,
  X,
  Image as ImageIcon,
  Download,
  Building2,
  Link2,
  Wallet,
  Droplet,
  Banknote,
} from 'lucide-react';
import { useBuilding } from '../context/BuildingContext';
import {
  InvoiceCategory,
  InvoiceFund,
  InvoiceRecord,
  InvoiceStatus,
} from '../types/building';
import {
  formatCurrency,
  formatDateArabic,
  getArabicMonthName,
  tafqeetArabic,
} from '../utils/arabicNumbers';

const CATEGORY_LABELS: Record<InvoiceCategory, string> = {
  electricity: 'كهرباء ومرافق',
  water_bill: 'فاتورة مياه',
  elevator: 'مصعد وأسانسير',
  maintenance: 'صيانة وإصلاحات',
  cleaning: 'نظافة ومستلزمات',
  doorman: 'حراسة ومرتبات',
  spare_parts: 'قطع غيار',
  emergency: 'مصروفات طوارئ',
  other: 'أخرى',
};

const FUND_LABELS: Record<InvoiceFund, string> = {
  general: 'الصندوق العام',
  water: 'صندوق المياه والمواتير',
  other: 'صندوق / جهة أخرى',
};

const PAYMENT_METHOD_LABELS: Record<NonNullable<InvoiceRecord['paymentMethod']>, string> = {
  cash: 'نقدي',
  transfer: 'تحويل بنكي / إنستاباي',
  bank_check: 'شيك بنكي',
  other: 'وسيلة أخرى',
};

async function compressInvoiceImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxWidth = 1100;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const width = Math.round(img.width * scale);
        const height = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.onerror = () => reject(new Error('تعذر قراءة ملف الصورة'));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('تعذر تحميل ملف الصورة'));
    reader.readAsDataURL(file);
  });
}

export const InvoicesManager: React.FC = () => {
  const {
    settings,
    invoices,
    addInvoice,
    updateInvoice,
    deleteInvoice,
    markInvoicePaid,
    importInvoicesFromLedgers,
  } = useBuilding();

  const todayISO = new Date().toISOString().split('T')[0];

  // Filters & search
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'unpaid'>('all');
  const [fundFilter, setFundFilter] = useState<'all' | InvoiceFund>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | InvoiceCategory>('all');
  const [monthFilter, setMonthFilter] = useState<string>('all');

  // Notices
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Add / Edit modal state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState<InvoiceRecord | null>(null);

  const [formNumber, setFormNumber] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formVendor, setFormVendor] = useState('');
  const [formFund, setFormFund] = useState<InvoiceFund>('general');
  const [formCategory, setFormCategory] = useState<InvoiceCategory>('electricity');
  const [formAmount, setFormAmount] = useState<string>('');
  const [formDate, setFormDate] = useState(todayISO);
  const [formDueDate, setFormDueDate] = useState('');
  const [formStatus, setFormStatus] = useState<InvoiceStatus>('paid');
  const [formPaidDate, setFormPaidDate] = useState(todayISO);
  const [formPaymentMethod, setFormPaymentMethod] =
    useState<NonNullable<InvoiceRecord['paymentMethod']>>('cash');
  const [formNotes, setFormNotes] = useState('');
  const [formAttachmentUrl, setFormAttachmentUrl] = useState<string | undefined>(undefined);
  const [formAttachmentName, setFormAttachmentName] = useState<string | undefined>(undefined);
  const [postToLedger, setPostToLedger] = useState<boolean>(true);
  const [isCompressingImage, setIsCompressingImage] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Action modals
  const [invoiceToPay, setInvoiceToPay] = useState<InvoiceRecord | null>(null);
  const [payModalDate, setPayModalDate] = useState(todayISO);
  const [payModalMethod, setPayModalMethod] =
    useState<NonNullable<InvoiceRecord['paymentMethod']>>('cash');
  const [payModalPostToLedger, setPayModalPostToLedger] = useState(true);

  const [invoiceToDelete, setInvoiceToDelete] = useState<InvoiceRecord | null>(null);
  const [printInvoice, setPrintInvoice] = useState<InvoiceRecord | null>(null);

  // Effective status helper (auto-detect overdue pending invoices)
  const getEffectiveStatus = (inv: InvoiceRecord): InvoiceStatus => {
    if (inv.status === 'paid') return 'paid';
    if (inv.status === 'overdue') return 'overdue';
    if (inv.dueDate && inv.dueDate < todayISO) return 'overdue';
    return 'pending';
  };

  // Next suggested invoice number
  const suggestNextInvoiceNumber = () => {
    const year = new Date().getFullYear();
    const nextIdx = invoices.length + 1;
    return `INV-${year}-${String(nextIdx).padStart(3, '0')}`;
  };

  const openAddModal = () => {
    setEditingInvoice(null);
    setFormNumber(suggestNextInvoiceNumber());
    setFormTitle('');
    setFormVendor('');
    setFormFund('general');
    setFormCategory('electricity');
    setFormAmount('');
    setFormDate(todayISO);
    setFormDueDate('');
    setFormStatus('paid');
    setFormPaidDate(todayISO);
    setFormPaymentMethod('cash');
    setFormNotes('');
    setFormAttachmentUrl(undefined);
    setFormAttachmentName(undefined);
    setPostToLedger(true);
    setIsFormOpen(true);
  };

  const openEditModal = (inv: InvoiceRecord) => {
    setEditingInvoice(inv);
    setFormNumber(inv.invoiceNumber);
    setFormTitle(inv.title);
    setFormVendor(inv.vendorName);
    setFormFund(inv.fundType);
    setFormCategory(inv.category);
    setFormAmount(String(inv.amount));
    setFormDate(inv.invoiceDate);
    setFormDueDate(inv.dueDate || '');
    setFormStatus(inv.status);
    setFormPaidDate(inv.paidDate || inv.invoiceDate || todayISO);
    setFormPaymentMethod(inv.paymentMethod || 'cash');
    setFormNotes(inv.notes || '');
    setFormAttachmentUrl(inv.attachmentDataUrl);
    setFormAttachmentName(inv.attachmentName);
    setPostToLedger(false);
    setIsFormOpen(true);
  };

  const handleAttachmentChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setNotice({
        type: 'error',
        text: 'يرجى اختيار ملف صورة (JPG / PNG / WebP) لصورة الفاتورة.',
      });
      return;
    }
    try {
      setIsCompressingImage(true);
      const compressed = await compressInvoiceImage(file);
      setFormAttachmentUrl(compressed);
      setFormAttachmentName(file.name);
    } catch {
      setNotice({
        type: 'error',
        text: 'تعذر معالجة الصورة المختارة.',
      });
    } finally {
      setIsCompressingImage(false);
    }
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = parseFloat(formAmount);
    if (!formTitle.trim() || isNaN(numericAmount) || numericAmount <= 0) {
      setNotice({
        type: 'error',
        text: 'يرجى إدخال بيان الفاتورة ومبلغ صحيح أكبر من صفر.',
      });
      return;
    }

    const payload: Omit<InvoiceRecord, 'id' | 'createdAt'> = {
      invoiceNumber: formNumber.trim() || suggestNextInvoiceNumber(),
      title: formTitle.trim(),
      vendorName: formVendor.trim() || 'مورد / جهة غير محددة',
      fundType: formFund,
      category: formCategory,
      amount: +numericAmount.toFixed(2),
      invoiceDate: formDate || todayISO,
      dueDate: formDueDate || undefined,
      status: formStatus,
      paidDate: formStatus === 'paid' ? formPaidDate || formDate || todayISO : undefined,
      paymentMethod: formStatus === 'paid' ? formPaymentMethod : undefined,
      attachmentDataUrl: formAttachmentUrl,
      attachmentName: formAttachmentName,
      notes: formNotes.trim() || undefined,
      linkedLedgerId: editingInvoice?.linkedLedgerId,
    };

    if (editingInvoice) {
      updateInvoice({
        ...editingInvoice,
        ...payload,
      });
      setNotice({
        type: 'success',
        text: `تم تحديث بيانات الفاتورة رقم ${payload.invoiceNumber} بنجاح.`,
      });
    } else {
      const shouldPost =
        postToLedger &&
        payload.status === 'paid' &&
        (payload.fundType === 'general' || payload.fundType === 'water');
      addInvoice(payload, { postToLedger: shouldPost });
      setNotice({
        type: 'success',
        text: shouldPost
          ? `تم تسجيل الفاتورة رقم ${payload.invoiceNumber} وترحيلها كمنصرف في ${FUND_LABELS[payload.fundType]}.`
          : `تم تسجيل الفاتورة رقم ${payload.invoiceNumber} في السجل بنجاح.`,
      });
    }
    setIsFormOpen(false);
    setEditingInvoice(null);
  };

  const handleOpenPayModal = (inv: InvoiceRecord) => {
    setInvoiceToPay(inv);
    setPayModalDate(todayISO);
    setPayModalMethod(inv.paymentMethod || 'cash');
    setPayModalPostToLedger(!inv.linkedLedgerId && (inv.fundType === 'general' || inv.fundType === 'water'));
  };

  const handleConfirmPay = () => {
    if (!invoiceToPay) return;
    markInvoicePaid(invoiceToPay.id, payModalDate, payModalMethod, payModalPostToLedger);
    setNotice({
      type: 'success',
      text: payModalPostToLedger
        ? `تم تسجيل سداد الفاتورة ${invoiceToPay.invoiceNumber} وترحيلها للصندوق.`
        : `تم تسجيل سداد الفاتورة ${invoiceToPay.invoiceNumber} بنجاح.`,
    });
    setInvoiceToPay(null);
  };

  const handleImportFromLedgers = () => {
    const addedCount = importInvoicesFromLedgers();
    if (addedCount > 0) {
      setNotice({
        type: 'success',
        text: `تم استيراد ${addedCount} فاتورة من حركات المنصرف في الصندوق العام وصندوق المياه والمواتير.`,
      });
    } else {
      setNotice({
        type: 'success',
        text: 'جميع مصروفات الصناديق المسجلة مستوردة ومرتبطة بالفعل في سجل الفواتير.',
      });
    }
  };

  // Summary metrics
  const stats = useMemo(() => {
    let totalAmount = 0;
    let paidCount = 0;
    let paidAmount = 0;
    let unpaidCount = 0;
    let unpaidAmount = 0;
    let overdueCount = 0;
    let generalAmount = 0;
    let waterAmount = 0;

    invoices.forEach((inv) => {
      const amt = Number(inv.amount || 0);
      totalAmount += amt;
      const eff = getEffectiveStatus(inv);
      if (eff === 'paid') {
        paidCount++;
        paidAmount += amt;
      } else {
        unpaidCount++;
        unpaidAmount += amt;
        if (eff === 'overdue') overdueCount++;
      }
      if (inv.fundType === 'general') generalAmount += amt;
      if (inv.fundType === 'water') waterAmount += amt;
    });

    return {
      totalCount: invoices.length,
      totalAmount,
      paidCount,
      paidAmount,
      unpaidCount,
      unpaidAmount,
      overdueCount,
      generalAmount,
      waterAmount,
    };
  }, [invoices, todayISO]);

  // Filtered & sorted invoices
  const filteredInvoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return invoices
      .filter((inv) => {
        const eff = getEffectiveStatus(inv);
        if (statusFilter === 'paid' && eff !== 'paid') return false;
        if (statusFilter === 'unpaid' && eff === 'paid') return false;
        if (fundFilter !== 'all' && inv.fundType !== fundFilter) return false;
        if (categoryFilter !== 'all' && inv.category !== categoryFilter) return false;
        if (monthFilter !== 'all' && inv.invoiceDate) {
          const m = parseInt(inv.invoiceDate.split('-')[1], 10);
          if (m !== parseInt(monthFilter, 10)) return false;
        }
        if (q) {
          const match =
            inv.invoiceNumber.toLowerCase().includes(q) ||
            inv.title.toLowerCase().includes(q) ||
            inv.vendorName.toLowerCase().includes(q) ||
            (inv.notes || '').toLowerCase().includes(q) ||
            String(inv.amount).includes(q);
          if (!match) return false;
        }
        return true;
      })
      .sort((a, b) => (b.invoiceDate || '').localeCompare(a.invoiceDate || ''));
  }, [invoices, searchQuery, statusFilter, fundFilter, categoryFilter, monthFilter, todayISO]);

  const filteredTotalAmount = useMemo(
    () => filteredInvoices.reduce((s, i) => s + Number(i.amount || 0), 0),
    [filteredInvoices]
  );

  // CSV Export (UTF-8 BOM for Arabic Excel)
  const handleExportCSV = () => {
    const headers = [
      'رقم الفاتورة',
      'التاريخ',
      'تاريخ الاستحقاق',
      'البيان',
      'الجهة / المورد',
      'الصندوق',
      'التصنيف',
      'المبلغ (ج.م)',
      'الحالة',
      'تاريخ السداد',
      'وسيلة الدفع',
      'ملاحظات',
    ];
    const rows = filteredInvoices.map((inv) => {
      const eff = getEffectiveStatus(inv);
      const statusText = eff === 'paid' ? 'مسددة' : eff === 'overdue' ? 'متأخرة' : 'قيد السداد';
      return [
        inv.invoiceNumber,
        inv.invoiceDate,
        inv.dueDate || '',
        inv.title,
        inv.vendorName,
        FUND_LABELS[inv.fundType],
        CATEGORY_LABELS[inv.category],
        inv.amount.toFixed(2),
        statusText,
        inv.paidDate || '',
        inv.paymentMethod ? PAYMENT_METHOD_LABELS[inv.paymentMethod] : '',
        inv.notes || '',
      ]
        .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
        .join(',');
    });
    const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `invoices_register_${todayISO}.csv`;
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }, 1500);
  };

  return (
    <>
      {/* Main Screen Content (Hidden cleanly when printing a specific invoice) */}
      <div className={printInvoice ? 'no-print space-y-6' : 'space-y-6'}>
        {/* Header Bar */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
                <Receipt className="w-5 h-5 text-amber-600" />
                <span>سجل الفواتير ومستندات الصرف</span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                حفظ وأرشفة فواتير الكهرباء والمياه والصيانة والموردين مع متابعة تواريخ الاستحقاق وصور المستندات والربط بالصناديق
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                onClick={handleImportFromLedgers}
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-xl transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                title="استيراد حركات المنصرف المسجلة في الصندوق العام وصندوق المياه كفواتير"
              >
                <Download className="w-4 h-4 text-cyan-600" />
                <span>استيراد فواتير الصناديق</span>
              </button>

              <button
                onClick={handleExportCSV}
                disabled={filteredInvoices.length === 0}
                className="px-3.5 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>تصدير Excel</span>
              </button>

              <button
                onClick={openAddModal}
                className="px-4 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 dark:bg-amber-500 dark:hover:bg-amber-600 rounded-xl transition-colors flex items-center gap-1.5 whitespace-nowrap shadow-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>تسجيل فاتورة جديدة</span>
              </button>
            </div>
          </div>

          {notice && (
            <div
              className={`mt-4 p-3 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                notice.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                  : 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800'
              }`}
            >
              <div className="flex items-center gap-2">
                {notice.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                )}
                <span>{notice.text}</span>
              </div>
              <button
                onClick={() => setNotice(null)}
                className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* 4 KPI Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              إجمالي الفواتير المسجلة
            </span>
            <div className="mt-2 text-xl sm:text-2xl font-black text-slate-900 dark:text-white tabular-nums">
              {formatCurrency(stats.totalAmount)}
            </div>
            <div className="mt-2 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 tabular-nums">
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {stats.totalCount} فاتورة
              </span>
              <span aria-hidden="true">·</span>
              <span>في السجل</span>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
            <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              الفواتير المسددة
            </span>
            <div className="mt-2 text-xl sm:text-2xl font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
              {formatCurrency(stats.paidAmount)}
            </div>
            <div className="mt-2 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 tabular-nums">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>{stats.paidCount} فاتورة مسددة</span>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
            <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">
              فواتير قيد السداد / مستحقة
            </span>
            <div className="mt-2 text-xl sm:text-2xl font-black text-amber-700 dark:text-amber-400 tabular-nums">
              {formatCurrency(stats.unpaidAmount)}
            </div>
            <div className="mt-2 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 tabular-nums">
              <Clock className="w-3.5 h-3.5 text-amber-600" />
              <span>{stats.unpaidCount} غير مسددة</span>
              {stats.overdueCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-rose-600 dark:text-rose-400 font-bold">
                    {stats.overdueCount} متأخرة
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              توزيع الصناديق
            </span>
            <div className="mt-2 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400 flex items-center gap-1">
                  <Wallet className="w-3.5 h-3.5 text-slate-500" />
                  الصندوق العام:
                </span>
                <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                  {formatCurrency(stats.generalAmount)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-cyan-700 dark:text-cyan-400 flex items-center gap-1">
                  <Droplet className="w-3.5 h-3.5 text-cyan-600" />
                  صندوق المياه:
                </span>
                <span className="font-bold text-cyan-800 dark:text-cyan-300 tabular-nums">
                  {formatCurrency(stats.waterAmount)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Search & Filters */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="بحث برقم الفاتورة، البيان، اسم المورد أو المبلغ..."
                className="w-full pr-9 pl-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-amber-500"
              />
            </div>

            {/* Segmented Status Tabs */}
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl shrink-0">
              <button
                onClick={() => setStatusFilter('all')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  statusFilter === 'all'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                الكل ({invoices.length})
              </button>
              <button
                onClick={() => setStatusFilter('paid')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  statusFilter === 'paid'
                    ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                مسددة ({stats.paidCount})
              </button>
              <button
                onClick={() => setStatusFilter('unpaid')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  statusFilter === 'unpaid'
                    ? 'bg-white dark:bg-slate-900 text-amber-700 dark:text-amber-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                مستحقة / غير مسددة ({stats.unpaidCount})
              </button>
            </div>
          </div>

          {/* Secondary Filters */}
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
            <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
              <Filter className="w-3.5 h-3.5" />
              <span>تصفية:</span>
            </div>

            <select
              value={fundFilter}
              onChange={(e) => setFundFilter(e.target.value as 'all' | InvoiceFund)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 text-xs focus:outline-hidden"
            >
              <option value="all">كل الصناديق</option>
              <option value="general">الصندوق العام</option>
              <option value="water">صندوق المياه والمواتير</option>
              <option value="other">جهة أخرى</option>
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'all' | InvoiceCategory)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 text-xs focus:outline-hidden"
            >
              <option value="all">كل التصنيفات</option>
              {(Object.keys(CATEGORY_LABELS) as InvoiceCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>

            <select
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 text-xs focus:outline-hidden"
            >
              <option value="all">كل الشهور</option>
              {Array.from({ length: 12 }, (_, idx) => idx + 1).map((m) => (
                <option key={m} value={String(m)}>
                  {getArabicMonthName(m)}
                </option>
              ))}
            </select>

            <div className="mr-auto text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              عرض <strong className="text-slate-900 dark:text-white">{filteredInvoices.length}</strong> فاتورة
              {' · '}
              إجمالي النتائج:{' '}
              <strong className="text-slate-900 dark:text-white">
                {formatCurrency(filteredTotalAmount)}
              </strong>
            </div>
          </div>
        </div>

        {/* Invoices Table or Empty State */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          {invoices.length === 0 ? (
            <div className="p-10 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 mx-auto flex items-center justify-center">
                <Receipt className="w-6 h-6" />
              </div>
              <div className="max-w-md mx-auto space-y-1.5">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  لا توجد فواتير مسجلة في السجل بعد
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  يمكنك البدء بتسجيل أول فاتورة جديدة مع إرفاق صورتها، أو استيراد جميع الفواتير والمصروفات المسجلة مسبقاً في الصندوق العام وصندوق المياه بضغطة واحدة.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  onClick={openAddModal}
                  className="px-4 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 dark:bg-amber-500 dark:hover:bg-amber-600 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>تسجيل أول فاتورة</span>
                </button>
                <button
                  onClick={handleImportFromLedgers}
                  className="px-4 py-2 text-xs font-semibold text-cyan-800 dark:text-cyan-300 bg-cyan-50 hover:bg-cyan-100 dark:bg-cyan-950/40 border border-cyan-200 dark:border-cyan-800 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>استيراد فواتير الصناديق المسجلة</span>
                </button>
              </div>
            </div>
          ) : filteredInvoices.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500 dark:text-slate-400">
              لا توجد فواتير مطابقة لخيارات البحث والتصفية الحالية.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    <th className="py-3 px-4 whitespace-nowrap">رقم الفاتورة</th>
                    <th className="py-3 px-4 whitespace-nowrap">التاريخ</th>
                    <th className="py-3 px-4">البيان والجهة / المورد</th>
                    <th className="py-3 px-4 whitespace-nowrap">الصندوق والتصنيف</th>
                    <th className="py-3 px-4 whitespace-nowrap text-left">المبلغ</th>
                    <th className="py-3 px-4 whitespace-nowrap">الحالة</th>
                    <th className="py-3 px-4 whitespace-nowrap text-center">المرفق</th>
                    <th className="py-3 px-4 whitespace-nowrap text-center">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {filteredInvoices.map((inv) => {
                    const effStatus = getEffectiveStatus(inv);
                    return (
                      <tr
                        key={inv.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-3 px-4 whitespace-nowrap font-mono font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                          {inv.invoiceNumber}
                        </td>

                        <td className="py-3 px-4 whitespace-nowrap tabular-nums">
                          <div className="text-slate-800 dark:text-slate-200 font-medium">
                            {formatDateArabic(inv.invoiceDate)}
                          </div>
                          {inv.dueDate && effStatus !== 'paid' && (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              استحقاق: {formatDateArabic(inv.dueDate)}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-4 min-w-[220px]">
                          <div className="font-bold text-slate-900 dark:text-white">
                            {inv.title}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-1.5">
                            <span>{inv.vendorName}</span>
                            {inv.linkedLedgerId && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-0.5 text-cyan-700 dark:text-cyan-400 font-medium">
                                  <Link2 className="w-3 h-3" />
                                  مرحل للصندوق
                                </span>
                              </>
                            )}
                          </div>
                          {inv.notes && (
                            <div className="text-[11px] text-slate-400 dark:text-slate-500 truncate max-w-xs mt-0.5">
                              {inv.notes}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="font-medium text-slate-800 dark:text-slate-200">
                            {FUND_LABELS[inv.fundType]}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {CATEGORY_LABELS[inv.category]}
                          </div>
                        </td>

                        <td className="py-3 px-4 whitespace-nowrap text-left font-mono font-black text-slate-900 dark:text-white tabular-nums">
                          {formatCurrency(inv.amount)}
                        </td>

                        <td className="py-3 px-4 whitespace-nowrap">
                          {effStatus === 'paid' ? (
                            <div className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-bold">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              <span>مسددة</span>
                            </div>
                          ) : effStatus === 'overdue' ? (
                            <div className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 font-bold">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              <span>متأخرة</span>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-bold">
                              <Clock className="w-3.5 h-3.5 shrink-0" />
                              <span>قيد السداد</span>
                            </div>
                          )}
                          {inv.paidDate && effStatus === 'paid' && (
                            <div className="text-[11px] text-slate-400 tabular-nums">
                              {formatDateArabic(inv.paidDate)}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-4 whitespace-nowrap text-center">
                          {inv.attachmentDataUrl ? (
                            <button
                              onClick={() => setPrintInvoice(inv)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-medium cursor-pointer"
                              title="عرض صورة الفاتورة"
                            >
                              <ImageIcon className="w-3.5 h-3.5 text-amber-600" />
                              <span>صورة</span>
                            </button>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>

                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="flex items-center justify-center gap-1">
                            {effStatus !== 'paid' && (
                              <button
                                onClick={() => handleOpenPayModal(inv)}
                                className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                                title="تسجيل سداد الفاتورة"
                              >
                                <Banknote className="w-3.5 h-3.5" />
                                <span>سداد</span>
                              </button>
                            )}

                            <button
                              onClick={() => setPrintInvoice(inv)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 dark:hover:text-white transition-colors cursor-pointer"
                              title="معاينة وطباعة الفاتورة"
                            >
                              <Printer className="w-4 h-4" />
                            </button>

                            <button
                              onClick={() => openEditModal(inv)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40 transition-colors cursor-pointer"
                              title="تعديل بيانات الفاتورة"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>

                            <button
                              onClick={() => setInvoiceToDelete(inv)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                              title="حذف الفاتورة"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Add / Edit Invoice Modal */}
      {isFormOpen && (
        <div className="no-print fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-xl w-full p-6 shadow-xl my-6 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <Receipt className="w-5 h-5 text-amber-600" />
                <span>{editingInvoice ? 'تعديل بيانات الفاتورة' : 'تسجيل فاتورة جديدة'}</span>
              </h3>
              <button
                onClick={() => {
                  setIsFormOpen(false);
                  setEditingInvoice(null);
                }}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveForm} className="mt-4 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    رقم الفاتورة *
                  </label>
                  <input
                    type="text"
                    required
                    value={formNumber}
                    onChange={(e) => setFormNumber(e.target.value)}
                    placeholder="مثال: INV-2026-001"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    المبلغ (ج.م) *
                  </label>
                  <input
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    value={formAmount}
                    onChange={(e) => setFormAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono font-bold text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  بيان الفاتورة *
                </label>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="مثال: فاتورة كهرباء السلم والمصعد - شهر نوفمبر 2026"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    الجهة / المورد / الفني
                  </label>
                  <input
                    type="text"
                    value={formVendor}
                    onChange={(e) => setFormVendor(e.target.value)}
                    placeholder="مثال: شركة كهرباء شمال القاهرة"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    الصندوق التابع له
                  </label>
                  <select
                    value={formFund}
                    onChange={(e) => setFormFund(e.target.value as InvoiceFund)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                  >
                    <option value="general">الصندوق العام</option>
                    <option value="water">صندوق المياه والمواتير</option>
                    <option value="other">صندوق / جهة أخرى</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    التصنيف
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value as InvoiceCategory)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                  >
                    {(Object.keys(CATEGORY_LABELS) as InvoiceCategory[]).map((cat) => (
                      <option key={cat} value={cat}>
                        {CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    تاريخ الفاتورة *
                  </label>
                  <input
                    type="date"
                    required
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    تاريخ الاستحقاق
                  </label>
                  <input
                    type="date"
                    value={formDueDate}
                    onChange={(e) => setFormDueDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              {/* Payment Status */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      حالة السداد
                    </label>
                    <select
                      value={formStatus}
                      onChange={(e) => setFormStatus(e.target.value as InvoiceStatus)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-hidden"
                    >
                      <option value="paid">مسددة</option>
                      <option value="pending">قيد السداد (مستحقة)</option>
                      <option value="overdue">متأخرة</option>
                    </select>
                  </div>

                  {formStatus === 'paid' && (
                    <>
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          تاريخ السداد
                        </label>
                        <input
                          type="date"
                          value={formPaidDate}
                          onChange={(e) => setFormPaidDate(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-hidden"
                        />
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          وسيلة الدفع
                        </label>
                        <select
                          value={formPaymentMethod}
                          onChange={(e) =>
                            setFormPaymentMethod(
                              e.target.value as NonNullable<InvoiceRecord['paymentMethod']>
                            )
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-hidden"
                        >
                          {(
                            Object.keys(PAYMENT_METHOD_LABELS) as NonNullable<
                              InvoiceRecord['paymentMethod']
                            >[]
                          ).map((m) => (
                            <option key={m} value={m}>
                              {PAYMENT_METHOD_LABELS[m]}
                            </option>
                          ))}
                        </select>
                      </div>
                    </>
                  )}
                </div>

                {!editingInvoice &&
                  formStatus === 'paid' &&
                  (formFund === 'general' || formFund === 'water') && (
                    <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300 font-medium pt-1">
                      <input
                        type="checkbox"
                        checked={postToLedger}
                        onChange={(e) => setPostToLedger(e.target.checked)}
                        className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                      />
                      <span>
                        ترحيل قيمة الفاتورة تلقائياً كمنصرف في{' '}
                        <strong>{FUND_LABELS[formFund]}</strong>
                      </span>
                    </label>
                  )}
              </div>

              {/* Attachment Image Upload */}
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  صورة الفاتورة الورقية (اختياري)
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAttachmentChange}
                  className="hidden"
                />
                {formAttachmentUrl ? (
                  <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={formAttachmentUrl}
                        alt={formAttachmentName || 'صورة الفاتورة'}
                        className="w-12 h-12 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                          {formAttachmentName || 'صورة مرفقة'}
                        </div>
                        <div className="text-[11px] text-emerald-600 dark:text-emerald-400">
                          جاهزة للحفظ والطباعة مع الفاتورة
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setFormAttachmentUrl(undefined);
                        setFormAttachmentName(undefined);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold cursor-pointer shrink-0"
                    >
                      إزالة
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={isCompressingImage}
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full py-3 px-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-amber-500 text-slate-600 dark:text-slate-400 hover:text-amber-700 flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    <span>
                      {isCompressingImage
                        ? 'جاري ضغط وتجهيز الصورة...'
                        : 'إرفاق صورة الفاتورة من الجهاز أو الكاميرا'}
                    </span>
                  </button>
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  ملاحظات إضافية
                </label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="أي تفاصيل أو رقم قراءة عداد أو شروط سداد..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setIsFormOpen(false);
                    setEditingInvoice(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-amber-500 dark:hover:bg-amber-600 text-white font-bold cursor-pointer"
                >
                  {editingInvoice ? 'حفظ التعديلات' : 'حفظ الفاتورة'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Settle / Mark Paid Modal */}
      {invoiceToPay && (
        <div className="no-print fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                <span>تأكيد سداد الفاتورة</span>
              </h3>
              <button
                onClick={() => setInvoiceToPay(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-1">
              <div className="font-bold text-slate-900 dark:text-white">{invoiceToPay.title}</div>
              <div className="text-slate-500 dark:text-slate-400 flex items-center gap-2">
                <span className="font-mono">{invoiceToPay.invoiceNumber}</span>
                <span aria-hidden="true">·</span>
                <span className="font-bold text-emerald-700 dark:text-emerald-400">
                  {formatCurrency(invoiceToPay.amount)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  تاريخ السداد
                </label>
                <input
                  type="date"
                  value={payModalDate}
                  onChange={(e) => setPayModalDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  وسيلة الدفع
                </label>
                <select
                  value={payModalMethod}
                  onChange={(e) =>
                    setPayModalMethod(
                      e.target.value as NonNullable<InvoiceRecord['paymentMethod']>
                    )
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  {(
                    Object.keys(PAYMENT_METHOD_LABELS) as NonNullable<
                      InvoiceRecord['paymentMethod']
                    >[]
                  ).map((m) => (
                    <option key={m} value={m}>
                      {PAYMENT_METHOD_LABELS[m]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {!invoiceToPay.linkedLedgerId &&
              (invoiceToPay.fundType === 'general' || invoiceToPay.fundType === 'water') && (
                <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300 font-medium">
                  <input
                    type="checkbox"
                    checked={payModalPostToLedger}
                    onChange={(e) => setPayModalPostToLedger(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>
                    ترحيل المبلغ تلقائياً كمنصرف في{' '}
                    <strong>{FUND_LABELS[invoiceToPay.fundType]}</strong>
                  </span>
                </label>
              )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                onClick={() => setInvoiceToPay(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                onClick={handleConfirmPay}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
              >
                تأكيد السداد
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {invoiceToDelete && (
        <div className="no-print fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-sm w-full p-6 shadow-xl space-y-4 text-xs">
            <div className="flex items-center gap-2 font-bold text-base text-rose-700 dark:text-rose-400">
              <AlertTriangle className="w-5 h-5" />
              <span>تأكيد حذف الفاتورة</span>
            </div>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              هل أنت متأكد من حذف الفاتورة رقم{' '}
              <strong className="font-mono">{invoiceToDelete.invoiceNumber}</strong> ({invoiceToDelete.title}) بقيمة{' '}
              <strong>{formatCurrency(invoiceToDelete.amount)}</strong> من سجل الفواتير؟
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setInvoiceToDelete(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold cursor-pointer"
              >
                تراجع
              </button>
              <button
                onClick={() => {
                  deleteInvoice(invoiceToDelete.id);
                  setNotice({
                    type: 'success',
                    text: `تم حذف الفاتورة ${invoiceToDelete.invoiceNumber} من السجل.`,
                  });
                  setInvoiceToDelete(null);
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
              >
                نعم، احذف الفاتورة
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Isolated Print & Preview Voucher Modal */}
      {printInvoice && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto print:static print:inset-auto print:bg-white print:p-0 print:block print:overflow-visible">
          <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-3xl max-w-2xl w-full p-6 shadow-2xl relative my-6 print:shadow-none print:border-none print:rounded-none print:p-0 print:my-0 print:mx-auto">
            <div className="no-print flex items-center justify-between pb-4 mb-4 border-b border-slate-100 dark:border-slate-800">
              <span className="font-bold text-sm text-slate-800 dark:text-slate-200">
                معاينة وطباعة مستند الفاتورة
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>طباعة الفاتورة</span>
                </button>
                <button
                  onClick={() => setPrintInvoice(null)}
                  className="p-2 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Printable Invoice Sheet */}
            <div className="print-card print:border-2! print:border-slate-800! bg-white text-slate-900 p-6 sm:p-8 rounded-2xl border-2 border-slate-800 space-y-5">
              <div className="border-b-2 border-slate-800 pb-4 flex items-start justify-between gap-4">
                <div>
                  <span className="text-xs font-semibold text-slate-600 block">
                    اتحاد شاغلين {settings.buildingName}
                  </span>
                  <h2 className="text-xl font-black text-slate-900 mt-0.5 flex items-center gap-2">
                    <Building2 className="w-5 h-5 text-slate-700" />
                    <span>سند توثيق فاتورة ومصروف</span>
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">{settings.address}</p>
                </div>

                <div className="text-left font-mono">
                  <div className="text-xs text-slate-500">رقم الفاتورة</div>
                  <div className="text-base font-black text-slate-900">
                    {printInvoice.invoiceNumber}
                  </div>
                  <div className="text-xs text-slate-600 mt-1">
                    {formatDateArabic(printInvoice.invoiceDate)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-slate-500 block mb-0.5">الجهة / المورد:</span>
                  <strong className="text-slate-900 text-sm">{printInvoice.vendorName}</strong>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-slate-500 block mb-0.5">الصندوق والتصنيف:</span>
                  <strong className="text-slate-900">
                    {FUND_LABELS[printInvoice.fundType]} · {CATEGORY_LABELS[printInvoice.category]}
                  </strong>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-slate-300 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-slate-500">البيان:</span>
                  <strong className="text-slate-900 text-sm">{printInvoice.title}</strong>
                </div>
                <div className="flex items-center justify-between gap-4 pt-2 border-t border-slate-200">
                  <span className="text-slate-500">قيمة الفاتورة:</span>
                  <strong className="text-lg font-black font-mono text-slate-900 tabular-nums">
                    {formatCurrency(printInvoice.amount)}
                  </strong>
                </div>
                <div className="text-slate-700 font-semibold pt-1">
                  فقط وقدره: {tafqeetArabic(printInvoice.amount)} لا غير
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 text-xs">
                <div>
                  <span className="text-slate-500 block">الحالة:</span>
                  <strong className="text-slate-900">
                    {getEffectiveStatus(printInvoice) === 'paid'
                      ? 'مسددة بالكامل'
                      : getEffectiveStatus(printInvoice) === 'overdue'
                      ? 'متأخرة السداد'
                      : 'قيد السداد'}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">تاريخ السداد:</span>
                  <strong className="text-slate-900">
                    {printInvoice.paidDate ? formatDateArabic(printInvoice.paidDate) : '—'}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">وسيلة الدفع:</span>
                  <strong className="text-slate-900">
                    {printInvoice.paymentMethod
                      ? PAYMENT_METHOD_LABELS[printInvoice.paymentMethod]
                      : '—'}
                  </strong>
                </div>
              </div>

              {printInvoice.notes && (
                <div className="text-xs text-slate-700 bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <span className="font-bold text-slate-900">ملاحظات: </span>
                  {printInvoice.notes}
                </div>
              )}

              {printInvoice.attachmentDataUrl && (
                <div className="pt-2 border-t border-slate-200 space-y-2">
                  <span className="text-xs font-bold text-slate-700 block">
                    صورة المستند / الفاتورة المرفقة:
                  </span>
                  <img
                    src={printInvoice.attachmentDataUrl}
                    alt={printInvoice.title}
                    className="max-h-80 mx-auto rounded-xl border border-slate-300 object-contain"
                  />
                </div>
              )}

              <div className="pt-4 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
                <span>أمين الصندوق: {settings.treasurerName}</span>
                <span>توقيع المستلم / المراجعة: .........................</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
