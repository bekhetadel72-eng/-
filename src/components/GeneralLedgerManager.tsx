import React, { useState } from 'react';
import {
  Wallet,
  Plus,
  ArrowUpRight,
  ArrowDownRight,
  Trash2,
  Search,
  Filter,
  FileSpreadsheet,
  Printer,
  RotateCcw,
  Calendar,
  CheckCircle2,
  FileText,
  Download,
  Edit3,
} from 'lucide-react';
import { useBuilding } from '../context/BuildingContext';
import { GeneralLedgerItem } from '../types/building';
import { formatCurrency, formatDateArabic, getArabicMonthName } from '../utils/arabicNumbers';

interface GeneralLedgerManagerProps {
  onOpenAnnualReport?: () => void;
}

export const GeneralLedgerManager: React.FC<GeneralLedgerManagerProps> = ({
  onOpenAnnualReport,
}) => {
  const {
    generalLedger,
    addGeneralLedgerItem,
    updateGeneralLedgerItem,
    updateGeneralLedgerOpeningBalance,
    deleteGeneralLedgerItem,
    loadOfficialExpenses2026,
    syncDepositYieldsToLedger,
    generalFundBalance,
    generalTotalIncome,
    generalTotalExpenses,
    generalOpeningBalance,
    generalTotalSubscriptionsIncome,
    generalTotalDepositYieldsIncome,
    generalOtherIncome,
  } = useBuilding();

  const [isAddExpenseOpen, setIsAddExpenseOpen] = useState(false);
  const [isAddIncomeOpen, setIsAddIncomeOpen] = useState(false);
  const [isEditOpeningOpen, setIsEditOpeningOpen] = useState(false);
  const [openingInput, setOpeningInput] = useState<number>(11199);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'income' | 'expense'>('expense');
  const [filterMonth, setFilterMonth] = useState<string>('all');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [itemToEdit, setItemToEdit] = useState<GeneralLedgerItem | null>(null);
  const [itemToDelete, setItemToDelete] = useState<GeneralLedgerItem | null>(null);
  const [isRestoreConfirmOpen, setIsRestoreConfirmOpen] = useState(false);

  const openingEntry = generalLedger.find(
    (item) => item.id === 'gl-open-2026' || item.title.includes('رصيد افتتاحي')
  );
  const openingBalanceAmount = openingEntry ? openingEntry.amount : 11199;

  // Compute accurate chronological running balance across all general ledger entries
  const computedBalanceById = React.useMemo(() => {
    const map = new Map<string, number>();
    const withOrigIndex = generalLedger.map((item, idx) => ({ item, idx }));
    withOrigIndex.sort((a, b) => {
      const aOpen = a.item.id.startsWith('gl-open-') || a.item.title.includes('رصيد افتتاحي');
      const bOpen = b.item.id.startsWith('gl-open-') || b.item.title.includes('رصيد افتتاحي');
      if (aOpen && !bOpen) return -1;
      if (!aOpen && bOpen) return 1;
      const cmp = (a.item.date || '').localeCompare(b.item.date || '');
      if (cmp !== 0) return cmp;
      if (a.item.id.startsWith('gl-exp-') && b.item.id.startsWith('gl-exp-')) {
        return a.idx - b.idx;
      }
      return b.idx - a.idx;
    });

    let running = 0;
    withOrigIndex.forEach(({ item }) => {
      running = +(running + (item.type === 'income' ? item.amount : -item.amount)).toFixed(2);
      map.set(item.id, running);
    });
    return map;
  }, [generalLedger]);

  // Expense form
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState<number>(300);
  const [expCategory, setExpCategory] = useState<GeneralLedgerItem['category']>('elevator');
  const [expDate, setExpDate] = useState(new Date().toISOString().split('T')[0]);
  const [expReceipt, setExpReceipt] = useState('');
  const [expDesc, setExpDesc] = useState('');

  // Income form
  const [incTitle, setIncTitle] = useState('');
  const [incAmount, setIncAmount] = useState<number>(500);
  const [incCategory, setIncCategory] = useState<'subscription' | 'deposit_return' | 'other'>('deposit_return');
  const [incDate, setIncDate] = useState(new Date().toISOString().split('T')[0]);
  const [incReceipt, setIncReceipt] = useState('');
  const [incDesc, setIncDesc] = useState('');
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  // Edit form
  const [editType, setEditType] = useState<'income' | 'expense'>('expense');
  const [editTitle, setEditTitle] = useState('');
  const [editAmount, setEditAmount] = useState<number>(0);
  const [editCategory, setEditCategory] = useState<GeneralLedgerItem['category']>('other');
  const [editDate, setEditDate] = useState('');
  const [editReceipt, setEditReceipt] = useState('');
  const [editDesc, setEditDesc] = useState('');

  // Filter items
  const filteredItems = generalLedger.filter((item) => {
    const matchesSearch =
      item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.description && item.description.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (item.receiptNumber && item.receiptNumber.includes(searchQuery)) ||
      item.amount.toString().includes(searchQuery);

    const matchesType = filterType === 'all' || item.type === filterType;

    let matchesMonth = true;
    if (filterMonth !== 'all' && item.date) {
      const monthNum = parseInt(item.date.split('-')[1], 10);
      matchesMonth = monthNum === parseInt(filterMonth, 10);
    }

    let matchesCategory = true;
    if (filterCategory !== 'all') {
      matchesCategory = item.category === filterCategory;
    }

    return matchesSearch && matchesType && matchesMonth && matchesCategory;
  });

  // Calculate stats for current filter
  const totalFilteredExpense = filteredItems
    .filter((i) => i.type === 'expense')
    .reduce((sum, i) => sum + i.amount, 0);
  const totalFilteredIncome = filteredItems
    .filter((i) => i.type === 'income')
    .reduce((sum, i) => sum + i.amount, 0);
  const operatingIncomeTotal = +(
    generalTotalSubscriptionsIncome +
    generalTotalDepositYieldsIncome +
    generalOtherIncome
  ).toFixed(2);

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    addGeneralLedgerItem({
      type: 'expense',
      category: expCategory,
      title: expTitle,
      amount: expAmount,
      date: expDate,
      receiptNumber: expReceipt,
      description: expDesc,
    });
    setExpTitle('');
    setExpAmount(300);
    setExpDesc('');
    setIsAddExpenseOpen(false);
  };

  const handleAddIncome = (e: React.FormEvent) => {
    e.preventDefault();
    addGeneralLedgerItem({
      type: 'income',
      category: incCategory,
      title: incTitle,
      amount: incAmount,
      date: incDate,
      receiptNumber: incReceipt,
      description: incDesc,
    });
    setIncTitle('');
    setIncAmount(500);
    setIncReceipt('');
    setIncDesc('');
    setIsAddIncomeOpen(false);
  };

  const handleOpenEdit = (item: GeneralLedgerItem) => {
    setItemToEdit(item);
    setEditType(item.type);
    setEditTitle(item.title);
    setEditAmount(item.amount);
    setEditCategory(item.category);
    setEditDate(item.date);
    setEditReceipt(item.receiptNumber || '');
    setEditDesc(item.description || '');
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemToEdit) return;
    updateGeneralLedgerItem({
      ...itemToEdit,
      type: editType,
      title: editTitle,
      amount: editAmount,
      category: editCategory,
      date: editDate,
      receiptNumber: editReceipt,
      description: editDesc,
    });
    setItemToEdit(null);
  };

  // Export to CSV / Excel
  const handleExportCSV = () => {
    const rows = [['التاريخ', 'النوع', 'البيان', 'المبلغ', 'الرصيد بعد الحركة', 'التصنيف']];
    filteredItems.forEach((item) => {
      const runningBal = computedBalanceById.get(item.id);
      rows.push([
        item.date,
        item.type === 'income' ? 'وارد' : 'منصرف',
        item.title,
        item.amount.toString(),
        runningBal !== undefined ? runningBal.toString() : '',
        getCategoryLabel(item.category),
      ]);
    });

    const csvContent = '\uFEFF' + rows.map((e) => e.map((val) => `"${val}"`).join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `جدول_منصرفات_العمارة_2026.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  function getCategoryLabel(category?: string): string {
    switch (category) {
      case 'doorman_salary':
        return 'مرتبات وعيديات';
      case 'elevator':
        return 'صيانة ومصاعد';
      case 'stair_electricity':
        return 'كهرباء وإنارة';
      case 'maintenance':
        return 'صيانة مواتير وانتركم';
      case 'cleaning':
        return 'نظافة ومستلزمات';
      case 'subscription':
        return 'اشتراكات';
      case 'deposit_return':
        return 'عوائد ودائع بنكية';
      case 'emergency':
        return 'مصروفات طوارئ';
      default:
        return 'مصروفات عامة';
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Header Card */}
      <div className="no-print bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-600 dark:text-amber-400 mb-1">
              <FileSpreadsheet className="w-4 h-4" />
              <span>دفتر المنصرفات المعتمد لعام 2026 · عمارة أولاد الملك</span>
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Wallet className="w-5 h-5 text-amber-500" />
              <span>جدول المنصرفات والخزينة العامة (47 حركة معتمدة)</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              جدول المنصرفات المسجلة من يناير إلى نوفمبر 2026 موضحاً التاريخ، البيان، المبلغ والرصيد بعد كل حركة
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {onOpenAnnualReport && (
              <button
                onClick={onOpenAnnualReport}
                className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                title="عرض وطباعة التقرير السنوي للصندوق العام"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>التقرير السنوي للصندوق العام</span>
              </button>
            )}

            <button
              onClick={() => window.print()}
              className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              title="طباعة جدول المنصرفات"
            >
              <Printer className="w-4 h-4" />
              <span>طباعة الجدول</span>
            </button>

            <button
              onClick={handleExportCSV}
              className="px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              title="تصدير إلى Excel"
            >
              <Download className="w-4 h-4" />
              <span>تصدير Excel</span>
            </button>

            <button
              onClick={() => setIsRestoreConfirmOpen(true)}
              className="px-3 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
              title="استعادة جدول المنصرفات المعتمد"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>استعادة جدول الدفتر</span>
            </button>

            <button
              onClick={() => {
                const count = syncDepositYieldsToLedger(true);
                setSyncNotice(`تم تحديث ومزامنة ${count} دفعة عائد وديعة في وارد الصندوق العام`);
                setTimeout(() => setSyncNotice(null), 4000);
              }}
              className="px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              title="تحديث ومزامنة عوائد الودائع البنكية المستحقة في وارد الصندوق"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>مزامنة عوائد الودائع</span>
            </button>

            <button
              onClick={() => setIsAddIncomeOpen(true)}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>تسجيل وارد جديد</span>
            </button>

            <button
              onClick={() => setIsAddExpenseOpen(true)}
              className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>تسجيل منصرف جديد</span>
            </button>
          </div>
        </div>

        {syncNotice && (
          <div className="mt-3 p-2.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2 font-semibold">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{syncNotice}</span>
          </div>
        )}

        {/* 4 Metric Cards for General Box & 2026 Sheet */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-5 pt-4 border-t border-slate-100 dark:border-slate-800">
          <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-xl border border-slate-200/60 dark:border-slate-700">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                الرصيد الافتتاحي (محول من العام السابق)
              </span>
              <button
                onClick={() => {
                  setOpeningInput(openingBalanceAmount);
                  setIsEditOpeningOpen(true);
                }}
                className="text-[11px] font-semibold text-amber-600 hover:text-amber-700 dark:text-amber-400 flex items-center gap-1 cursor-pointer"
                title="تعديل الرصيد الافتتاحي"
              >
                <Edit3 className="w-3 h-3" />
                <span>تعديل</span>
              </button>
            </div>
            <span className="text-xl font-black text-slate-900 dark:text-white tabular-nums font-mono">
              {formatCurrency(generalOpeningBalance || openingBalanceAmount)}
            </span>
            <span className="text-[11px] text-slate-500 block mt-0.5">
              محول من عام 2025 إلى 1 يناير 2026
            </span>
          </div>

          <div className="bg-emerald-50/70 dark:bg-emerald-950/20 p-3.5 rounded-xl border border-emerald-200/70 dark:border-emerald-800/40">
            <span className="text-xs text-emerald-800 dark:text-emerald-300 block mb-1">
              إجمالي وارد الصندوق (اشتراكات + عوائد ودائع)
            </span>
            <span className="text-xl font-black text-emerald-700 dark:text-emerald-400 tabular-nums font-mono">
              +{formatCurrency(operatingIncomeTotal)}
            </span>
            <span className="text-[11px] text-emerald-700/90 dark:text-emerald-300 block mt-0.5 tabular-nums">
              اشتراكات: {formatCurrency(generalTotalSubscriptionsIncome)} · عوائد ودائع:{' '}
              {formatCurrency(generalTotalDepositYieldsIncome)}
            </span>
          </div>

          <div className="bg-rose-50 dark:bg-rose-950/30 p-3.5 rounded-xl border border-rose-100 dark:border-rose-800/40">
            <span className="text-xs text-rose-800 dark:text-rose-300 block mb-1">
              إجمالي المنصرف المعتمد بالجدول
            </span>
            <span className="text-xl font-black text-rose-700 dark:text-rose-400 tabular-nums font-mono">
              -{formatCurrency(generalTotalExpenses)}
            </span>
            <span className="text-[11px] text-rose-600/80 block mt-0.5">
              {generalLedger.filter((i) => i.type === 'expense').length} حركة منصرف مسجلة
            </span>
          </div>

          <div className="bg-cyan-50/80 dark:bg-cyan-950/30 p-3.5 rounded-xl border border-cyan-200 dark:border-cyan-800/40">
            <span className="text-xs text-cyan-900 dark:text-cyan-300 block mb-1">
              الرصيد الختامي بعد الحركات
            </span>
            <span
              className={`text-xl font-black tabular-nums font-mono ${
                generalFundBalance >= 0
                  ? 'text-cyan-900 dark:text-cyan-300'
                  : 'text-rose-700 dark:text-rose-400'
              }`}
            >
              {formatCurrency(generalFundBalance)}
            </span>
            <span className="text-[11px] text-cyan-700 dark:text-cyan-400 block mt-0.5">
              إجمالي الوارد والافتتاحي: {formatCurrency(generalTotalIncome)}
            </span>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="no-print bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="بحث في البيان (مدحت، كهرباء، اسانسير، انتركم، مواتير)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-3 pr-9 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-hidden text-slate-900 dark:text-white"
          />
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto flex-wrap">
          {/* Month selector filter */}
          <select
            value={filterMonth}
            onChange={(e) => setFilterMonth(e.target.value)}
            className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 px-3 py-1.5 rounded-xl focus:outline-hidden cursor-pointer"
          >
            <option value="all">كل الشهور (1 إلى 12)</option>
            <option value="1">يناير 2026</option>
            <option value="2">فبراير 2026</option>
            <option value="3">مارس 2026</option>
            <option value="4">أبريل 2026</option>
            <option value="5">مايو 2026</option>
            <option value="6">يونيو 2026</option>
            <option value="7">يوليو 2026</option>
            <option value="8">أغسطس 2026</option>
            <option value="9">سبتمبر 2026</option>
            <option value="10">أكتوبر 2026</option>
            <option value="11">نوفمبر 2026</option>
            <option value="12">ديسمبر 2026</option>
          </select>

          {/* Category filter */}
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 px-3 py-1.5 rounded-xl focus:outline-hidden cursor-pointer"
          >
            <option value="all">كل البنود والتصنيفات</option>
            <option value="deposit_return">عوائد ودائع بنكية (وارد)</option>
            <option value="subscription">اشتراكات ورصيد افتتاحي (وارد)</option>
            <option value="doorman_salary">مرتب مدحت وعيديات</option>
            <option value="elevator">صيانة وقطع غيار المصعد</option>
            <option value="stair_electricity">كهرباء السلم والمواتير</option>
            <option value="maintenance">صيانة مواتير وانتركم وكهرباء</option>
            <option value="cleaning">أدوات نظافة ولمبات</option>
            <option value="other">ودائع وأخرى</option>
          </select>

          {/* Type filter */}
          <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs">
            <button
              onClick={() => setFilterType('expense')}
              className={`px-3 py-1 rounded-lg font-medium transition-colors cursor-pointer ${
                filterType === 'expense'
                  ? 'bg-white dark:bg-slate-900 text-rose-600 shadow-xs font-bold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              المنصرف فقط ({generalLedger.filter((i) => i.type === 'expense').length})
            </button>
            <button
              onClick={() => setFilterType('income')}
              className={`px-3 py-1 rounded-lg font-medium transition-colors cursor-pointer ${
                filterType === 'income'
                  ? 'bg-white dark:bg-slate-900 text-emerald-600 shadow-xs font-bold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              الوارد فقط ({generalLedger.filter((i) => i.type === 'income').length})
            </button>
            <button
              onClick={() => setFilterType('all')}
              className={`px-3 py-1 rounded-lg font-medium transition-colors cursor-pointer ${
                filterType === 'all'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs font-bold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              الكل ({generalLedger.length})
            </button>
          </div>
        </div>
      </div>

      {/* Main Expenses Table (Matches PDF Ledger Format) */}
      <div className="print-card bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
        {/* Printable Sheet Title Header */}
        <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white flex items-center gap-2">
              <FileText className="w-4 h-4 text-amber-500" />
              <span>
                {filterType === 'income'
                  ? 'سجل وارد الصندوق العام (الاشتراكات وعوائد الودائع)'
                  : filterType === 'all'
                  ? 'كشف حساب الصندوق العام الشامل لعام 2026 (وارد ومنصرف)'
                  : 'جدول المنصرفات الرسمية لعام 2026'}
              </span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              عمارة أولاد الملك - 9 شارع القضاعي - شبرا مصر · إجمالي المعروض:{' '}
              <span className="font-bold font-mono text-slate-900 dark:text-white">
                {filteredItems.length} بند
              </span>
              {totalFilteredIncome > 0 && (
                <>
                  {' '}
                  · وارد:{' '}
                  <span className="font-bold font-mono text-emerald-600 dark:text-emerald-400">
                    +{formatCurrency(totalFilteredIncome)}
                  </span>
                </>
              )}
              {totalFilteredExpense > 0 && (
                <>
                  {' '}
                  · منصرف:{' '}
                  <span className="font-bold font-mono text-rose-600 dark:text-rose-400">
                    -{formatCurrency(totalFilteredExpense)}
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/90 text-slate-600 dark:text-slate-300 font-bold border-b-2 border-slate-200 dark:border-slate-700">
              <tr>
                <th className="py-3 px-4 w-12 text-center text-slate-400">م</th>
                <th className="py-3 px-4 w-32">التاريخ</th>
                <th className="py-3 px-4">البيان / بند المنصرف</th>
                <th className="py-3 px-4 text-left font-mono">المبلغ (جنيه)</th>
                <th className="py-3 px-4 text-left font-mono">الرصيد بعد الحركة (جنيه)</th>
                <th className="no-print py-3 px-4">التصنيف</th>
                <th className="no-print py-3 px-4 text-center">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-normal">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    لا توجد بنود تطابق البحث أو التصفية الحالية
                  </td>
                </tr>
              ) : (
                filteredItems.map((item, index) => {
                  const isOpening = item.id === 'gl-open-2026';

                  return (
                    <tr
                      key={item.id}
                      className={
                        isOpening
                          ? 'bg-amber-50/40 dark:bg-amber-950/20 font-semibold'
                          : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors'
                      }
                    >
                      {/* Index # */}
                      <td className="py-2.5 px-4 text-center text-slate-400 font-mono text-[11px]">
                        {index + 1}
                      </td>

                      {/* Date */}
                      <td className="py-2.5 px-4 font-mono font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {item.date}
                      </td>

                      {/* Title / Description */}
                      <td className="py-2.5 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {item.title}
                        </div>
                        {item.description && (
                          <div className="text-[11px] text-slate-500 mt-0.5">{item.description}</div>
                        )}
                      </td>

                      {/* Amount Out / In */}
                      <td className="py-2.5 px-4 text-left font-mono font-bold tabular-nums">
                        {item.type === 'income' ? (
                          <span className="text-emerald-600 dark:text-emerald-400">
                            +{item.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                          </span>
                        ) : (
                          <span className="text-rose-600 dark:text-rose-400">
                            {item.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                          </span>
                        )}
                      </td>

                      {/* Running Balance after transaction */}
                      <td className="py-2.5 px-4 text-left font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                        {(() => {
                          const computedBal = computedBalanceById.get(item.id);
                          return computedBal !== undefined ? (
                            <span className={computedBal < 0 ? 'text-rose-600 dark:text-rose-400' : ''}>
                              {computedBal.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                            </span>
                          ) : (
                            <span className="text-slate-400">-</span>
                          );
                        })()}
                      </td>

                      {/* Category Badge */}
                      <td className="no-print py-2.5 px-4">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px]">
                          {getCategoryLabel(item.category)}
                        </span>
                      </td>

                      {/* Action */}
                      <td className="no-print py-2.5 px-4 text-center">
                        {!isOpening && (
                          <div className="inline-flex items-center justify-center gap-1">
                            <button
                              onClick={() => handleOpenEdit(item)}
                              className="p-1 text-slate-400 hover:text-amber-600 rounded transition-colors cursor-pointer"
                              title="تعديل بيانات الحركة"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => setItemToDelete(item)}
                              className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors cursor-pointer"
                              title="حذف البند"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {/* Table Footer Totals */}
            <tfoot className="bg-slate-50 dark:bg-slate-800 font-bold border-t-2 border-slate-200 dark:border-slate-700">
              <tr>
                <td colSpan={3} className="py-3 px-4 text-slate-700 dark:text-slate-200">
                  {filterType === 'income'
                    ? 'إجمالي الوارد المعروض بالجدول:'
                    : filterType === 'expense'
                    ? 'إجمالي المنصرف المعروض بالجدول:'
                    : 'صافي الحركات المعروضة بالجدول:'}
                </td>
                <td className="py-3 px-4 text-left font-mono font-black text-sm">
                  {filterType === 'income' ? (
                    <span className="text-emerald-600 dark:text-emerald-400">
                      +{totalFilteredIncome.toLocaleString('en-US', { minimumFractionDigits: 2 })} ج
                    </span>
                  ) : filterType === 'expense' ? (
                    <span className="text-rose-600 dark:text-rose-400">
                      -{totalFilteredExpense.toLocaleString('en-US', { minimumFractionDigits: 2 })} ج
                    </span>
                  ) : (
                    <span
                      className={
                        totalFilteredIncome - totalFilteredExpense >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }
                    >
                      {(totalFilteredIncome - totalFilteredExpense).toLocaleString('en-US', {
                        minimumFractionDigits: 2,
                      })}{' '}
                      ج
                    </span>
                  )}
                </td>
                <td className="py-3 px-4 text-left font-mono font-black text-slate-900 dark:text-white text-sm">
                  {generalFundBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })} ج
                </td>
                <td colSpan={2} className="no-print"></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Modal: Add General Expense */}
      {isAddExpenseOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white mb-4">
              تسجيل منصرف عام جديد للعمارة
            </h3>

            <form onSubmit={handleAddExpense} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  بيان المنصرف:
                </label>
                <input
                  type="text"
                  placeholder="مثال: مرتب مدحت / صيانة اسانسير / كهرباء / انتركم"
                  value={expTitle}
                  onChange={(e) => setExpTitle(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    المبلغ (جنيه):
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={expAmount}
                    onChange={(e) => setExpAmount(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    التصنيف:
                  </label>
                  <select
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value as any)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
                  >
                    <option value="doorman_salary">مرتب مدحت وعيديات</option>
                    <option value="elevator">صيانة وقطع غيار المصعد (الأسانسير)</option>
                    <option value="stair_electricity">فاتورة كهرباء السلم والمواتير</option>
                    <option value="maintenance">صيانة مواتير وانتركم وكهرباء</option>
                    <option value="cleaning">أدوات نظافة ولمبات</option>
                    <option value="emergency">مصروفات طوارئ</option>
                    <option value="other">أخرى</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    التاريخ:
                  </label>
                  <input
                    type="date"
                    value={expDate}
                    onChange={(e) => setExpDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    رقم الإيصال / الفاتورة:
                  </label>
                  <input
                    type="text"
                    placeholder="GL-..."
                    value={expReceipt}
                    onChange={(e) => setExpReceipt(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  ملاحظات:
                </label>
                <textarea
                  value={expDesc}
                  onChange={(e) => setExpDesc(e.target.value)}
                  rows={2}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAddExpenseOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-xs"
                >
                  حفظ المنصرف
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add General Income */}
      {isAddIncomeOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white mb-4">
              تسجيل وارد جديد للصندوق العام
            </h3>

            <form onSubmit={handleAddIncome} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  بيان الوارد:
                </label>
                <input
                  type="text"
                  placeholder="مثال: عائد وديعة بنكية / إيراد متنوع"
                  value={incTitle}
                  onChange={(e) => setIncTitle(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    المبلغ (جنيه):
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={incAmount}
                    onChange={(e) => setIncAmount(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    التصنيف:
                  </label>
                  <select
                    value={incCategory}
                    onChange={(e) =>
                      setIncCategory(
                        e.target.value as 'subscription' | 'deposit_return' | 'other'
                      )
                    }
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
                  >
                    <option value="deposit_return">عوائد ودائع بنكية</option>
                    <option value="subscription">اشتراكات</option>
                    <option value="other">إيرادات أخرى</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    التاريخ:
                  </label>
                  <input
                    type="date"
                    value={incDate}
                    onChange={(e) => setIncDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    رقم الإيصال / المرجع:
                  </label>
                  <input
                    type="text"
                    placeholder="DEP-..."
                    value={incReceipt}
                    onChange={(e) => setIncReceipt(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  ملاحظات:
                </label>
                <textarea
                  value={incDesc}
                  onChange={(e) => setIncDesc(e.target.value)}
                  rows={2}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAddIncomeOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs"
                >
                  حفظ الوارد
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Edit General Ledger Entry */}
      {itemToEdit && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
              <Edit3 className="w-4 h-4 text-amber-500" />
              <span>تعديل بيانات حركة في الصندوق العام</span>
            </h3>

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  نوع الحركة:
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setEditType('expense')}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      editType === 'expense'
                        ? 'bg-rose-50 border-rose-500 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    منصرف
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditType('income')}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      editType === 'income'
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    وارد
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  البيان / الوصف:
                </label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden text-slate-900 dark:text-white"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    المبلغ (جنيه):
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={editAmount}
                    onChange={(e) => setEditAmount(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden text-slate-900 dark:text-white"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    التصنيف:
                  </label>
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value as GeneralLedgerItem['category'])}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden text-slate-900 dark:text-white"
                  >
                    <option value="doorman_salary">مرتب مدحت وعيديات</option>
                    <option value="elevator">صيانة وقطع غيار المصعد</option>
                    <option value="stair_electricity">فاتورة كهرباء السلم والمواتير</option>
                    <option value="maintenance">صيانة مواتير وانتركم وكهرباء</option>
                    <option value="cleaning">أدوات نظافة ولمبات</option>
                    <option value="emergency">مصروفات طوارئ</option>
                    <option value="deposit_return">عوائد ودائع بنكية</option>
                    <option value="subscription">اشتراكات</option>
                    <option value="other">مصروفات / إيرادات عامة</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    التاريخ:
                  </label>
                  <input
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden text-slate-900 dark:text-white"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    رقم الإيصال / الفاتورة:
                  </label>
                  <input
                    type="text"
                    value={editReceipt}
                    onChange={(e) => setEditReceipt(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  ملاحظات:
                </label>
                <textarea
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  rows={2}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setItemToEdit(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-xl shadow-xs cursor-pointer"
                >
                  حفظ التعديلات
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* In-App Delete Confirmation Modal */}
      {itemToDelete && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-sm w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="p-2 bg-rose-100 dark:bg-rose-950/60 rounded-xl">
                <Trash2 className="w-5 h-5" />
              </div>
              <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                تأكيد حذف بند من المنصرفات
              </h4>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              هل أنت متأكد من حذف بند{' '}
              <span className="font-bold text-slate-900 dark:text-white">"{itemToDelete.title}"</span>{' '}
              بمبلغ{' '}
              <span className="font-bold font-mono text-rose-600">
                {formatCurrency(itemToDelete.amount)}
              </span>
              ؟
            </p>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                onClick={() => setItemToDelete(null)}
                className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
              >
                إلغاء
              </button>
              <button
                onClick={() => {
                  deleteGeneralLedgerItem(itemToDelete.id);
                  setItemToDelete(null);
                }}
                className="px-4 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
              >
                تأكيد الحذف
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Restore 2026 Confirmation Modal */}
      {isRestoreConfirmOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-sm w-full p-5 shadow-2xl space-y-4">
            <h4 className="font-bold text-sm text-slate-900 dark:text-white">
              استعادة جدول المنصرفات المعتمد لعام 2026
            </h4>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              هل ترغب في إعادة تحميل جدول المنصرفات الأصلي المعتمد (47 بنداً) من دفتر العمارة؟
            </p>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                onClick={() => setIsRestoreConfirmOpen(false)}
                className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
              >
                إلغاء
              </button>
              <button
                onClick={() => {
                  loadOfficialExpenses2026();
                  setIsRestoreConfirmOpen(false);
                }}
                className="px-4 py-1.5 bg-slate-900 text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
              >
                نعم، استعد الجدول
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Edit Opening Balance Modal */}
      {isEditOpeningOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-sm w-full p-5 shadow-2xl space-y-4">
            <h4 className="font-bold text-sm text-slate-900 dark:text-white">
              تعديل الرصيد الافتتاحي المحول من العام السابق
            </h4>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                updateGeneralLedgerOpeningBalance(openingInput);
                setIsEditOpeningOpen(false);
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  قيمة الرصيد الافتتاحي (جنيه):
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={openingInput}
                  onChange={(e) => setOpeningInput(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono font-bold bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden text-slate-900 dark:text-white"
                  required
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsEditOpeningOpen(false)}
                  className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
                >
                  حفظ الرصيد
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
