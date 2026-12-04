import React, { useState } from 'react';
import {
  Droplet,
  Plus,
  Users,
  Calculator,
  ArrowUpRight,
  ArrowDownRight,
  Trash2,
  Settings2,
  CheckCircle2,
  XCircle,
  Receipt,
  Printer,
  FileSpreadsheet,
  Calendar,
  Save,
  Check,
  Info,
  DollarSign,
  Wrench,
  Edit,
  ArrowLeftRight,
  RefreshCw,
  Search,
  Filter,
  AlertTriangle,
  FileText,
  Eye,
  CreditCard,
  Building,
} from 'lucide-react';
import { useBuilding } from '../context/BuildingContext';
import {
  WaterLedgerItem,
  Apartment,
  WaterMonthlyAssessment,
  CumulativeWaterDebtReportItem,
} from '../types/building';
import {
  formatCurrency,
  getArabicMonthName,
  tafqeetArabic,
  formatDateArabic,
  downloadCSV,
} from '../utils/arabicNumbers';

export const WaterLedgerManager: React.FC = () => {
  const {
    apartments,
    updateApartment,
    waterLedger,
    waterAssessments,
    addWaterLedgerItem,
    updateWaterLedgerItem,
    deleteWaterLedgerItem,
    waterFundBalance,
    waterTotalIncome,
    waterTotalExpenses,
    totalWaterShares,
    selectedYear,
    selectedMonth,
    setSelectedYear,
    setSelectedMonth,
    getWaterAssessment,
    updateWaterAssessmentAmounts,
    toggleWaterPayment,
    getCumulativeWaterDebtReport,
    recordCumulativeWaterPayment,
    getRecordedWaterMonths,
  } = useBuilding();

  const [activeSubTab, setActiveSubTab] = useState<'assessment' | 'cumulative_debt' | 'ledger'>('assessment');
  const [isAddExpenseOpen, setIsAddExpenseOpen] = useState(false);
  const [isAddIncomeOpen, setIsAddIncomeOpen] = useState(false);
  const [isManageSharesOpen, setIsManageSharesOpen] = useState(false);
  const [waterReceiptAptId, setWaterReceiptAptId] = useState<string | null>(null);
  const [itemToDelete, setItemToDelete] = useState<WaterLedgerItem | null>(null);

  // Cumulative Debt Management state
  const [debtSearch, setDebtSearch] = useState('');
  const [debtFilter, setDebtFilter] = useState<'all' | 'indebted' | 'paid' | 'non_participating'>('all');
  const [statementAptId, setStatementAptId] = useState<string | null>(null);
  const [settleAptId, setSettleAptId] = useState<string | null>(null);
  const [settleAmount, setSettleAmount] = useState<number>(0);
  const [settleNotes, setSettleNotes] = useState<string>('');
  const [settleDate, setSettleDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [isSettlingSuccess, setIsSettlingSuccess] = useState<boolean>(false);

  // Edit item state
  const [itemToEdit, setItemToEdit] = useState<WaterLedgerItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editAmount, setEditAmount] = useState<number>(0);
  const [editCategory, setEditCategory] = useState<WaterLedgerItem['category']>('bill');
  const [editDate, setEditDate] = useState('');
  const [editReceipt, setEditReceipt] = useState('');
  const [editDesc, setEditDesc] = useState('');

  // Current month's assessment
  const currentAssessment = getWaterAssessment(selectedYear, selectedMonth);

  // Form inputs for current month bill & motor maintenance
  const [billInput, setBillInput] = useState<number>(currentAssessment.billAmount || 0);
  const [maintInput, setMaintInput] = useState<number>(currentAssessment.maintenanceAmount || 0);
  const [notesInput, setNotesInput] = useState<string>(currentAssessment.notes || '');
  const [isSavedNotice, setIsSavedNotice] = useState(false);

  // Sync inputs when month/year changes or when waterLedger/waterAssessments update
  React.useEffect(() => {
    const assess = getWaterAssessment(selectedYear, selectedMonth);
    setBillInput(assess.billAmount);
    setMaintInput(assess.maintenanceAmount);
    setNotesInput(assess.notes || '');
  }, [selectedYear, selectedMonth, waterLedger, waterAssessments]);

  // Handle saving updated bill & maintenance
  const handleSaveAssessment = (e: React.FormEvent) => {
    e.preventDefault();
    updateWaterAssessmentAmounts(selectedYear, selectedMonth, billInput, maintInput, notesInput);
    setIsSavedNotice(true);
    setTimeout(() => setIsSavedNotice(false), 2500);
  };

  // Add individual expense/income states
  const [expenseTitle, setExpenseTitle] = useState('');
  const [expenseAmount, setExpenseAmount] = useState<number>(500);
  const [expenseCategory, setExpenseCategory] = useState<WaterLedgerItem['category']>('bill');
  const [expenseDate, setExpenseDate] = useState(new Date().toISOString().split('T')[0]);
  const [expenseReceipt, setExpenseReceipt] = useState('');
  const [expenseDesc, setExpenseDesc] = useState('');

  const [incomeTitle, setIncomeTitle] = useState('');
  const [incomeAmount, setIncomeAmount] = useState<number>(100);
  const [incomeDate, setIncomeDate] = useState(new Date().toISOString().split('T')[0]);
  const [incomeAptId, setIncomeAptId] = useState('');
  const [incomeDesc, setIncomeDesc] = useState('');

  const years = [2025, 2026, 2027, 2028, 2029];
  const months = Array.from({ length: 12 }, (_, i) => i + 1);

  // Participating apartments breakdown
  const fullShareApts = apartments.filter((a) => a.waterShare === 1);
  const halfShareApts = apartments.filter((a) => a.waterShare === 0.5);
  const nonParticipantApts = apartments.filter((a) => (a.waterShare || 0) === 0);

  // Calculation for current assessment
  const totalAmountToDivide = billInput + maintInput;
  const safeTotalShares = totalWaterShares > 0 ? totalWaterShares : 12.5;
  const calculatedCostPerShare = +(totalAmountToDivide / safeTotalShares).toFixed(2);
  const calculatedHalfCost = +(calculatedCostPerShare * 0.5).toFixed(2);

  // Calculate monthly collection summary for water assessment
  let totalDueThisMonth = 0;
  let totalCollectedThisMonth = 0;
  let paidCount = 0;

  apartments.forEach((apt) => {
    const pay = currentAssessment.payments[apt.id];
    if (apt.waterShare > 0) {
      const due = pay?.dueAmount || (apt.waterShare === 0.5 ? calculatedHalfCost : calculatedCostPerShare);
      totalDueThisMonth += due;
      if (pay?.isPaid) {
        totalCollectedThisMonth += pay.paidAmount || due;
        paidCount++;
      }
    }
  });

  const remainingThisMonth = Math.max(0, totalDueThisMonth - totalCollectedThisMonth);

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedDate = new Date(expenseDate);
    const expYear = !isNaN(parsedDate.getFullYear()) ? parsedDate.getFullYear() : selectedYear;
    const expMonth = !isNaN(parsedDate.getMonth()) ? parsedDate.getMonth() + 1 : selectedMonth;

    addWaterLedgerItem({
      type: 'expense',
      category: expenseCategory,
      title: expenseTitle,
      amount: expenseAmount,
      date: expenseDate,
      receiptNumber: expenseReceipt,
      description: expenseDesc,
      year: expYear,
      month: expMonth,
    });
    setExpenseTitle('');
    setExpenseAmount(500);
    setExpenseDesc('');
    setIsAddExpenseOpen(false);
  };

  const handleAddIncome = (e: React.FormEvent) => {
    e.preventDefault();
    const apt = apartments.find((a) => a.id === incomeAptId);
    const title =
      incomeTitle ||
      (apt
        ? `تحصيل اشتراك مياه ومواتير - شقة ${apt.unitNumber} (${apt.residentName})`
        : 'توريد لصندوق المياه');

    const parsedDate = new Date(incomeDate);
    const incYear = !isNaN(parsedDate.getFullYear()) ? parsedDate.getFullYear() : selectedYear;
    const incMonth = !isNaN(parsedDate.getMonth()) ? parsedDate.getMonth() + 1 : selectedMonth;

    addWaterLedgerItem({
      type: 'income',
      category: 'subscription',
      title,
      amount: incomeAmount,
      date: incomeDate,
      aptId: incomeAptId || undefined,
      description: incomeDesc,
      year: incYear,
      month: incMonth,
    });
    setIncomeTitle('');
    setIncomeAmount(100);
    setIncomeDesc('');
    setIsAddIncomeOpen(false);
  };

  const handleOpenEdit = (item: WaterLedgerItem) => {
    setItemToEdit(item);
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
    const parsedDate = new Date(editDate);
    const expYear = !isNaN(parsedDate.getFullYear()) ? parsedDate.getFullYear() : itemToEdit.year || selectedYear;
    const expMonth = !isNaN(parsedDate.getMonth()) ? parsedDate.getMonth() + 1 : itemToEdit.month || selectedMonth;

    updateWaterLedgerItem({
      ...itemToEdit,
      title: editTitle,
      amount: editAmount,
      date: editDate,
      category: editCategory,
      receiptNumber: editReceipt,
      description: editDesc,
      year: expYear,
      month: expMonth,
    });
    setItemToEdit(null);
  };

  const handleUpdateWaterShare = (apt: Apartment, newShare: number) => {
    updateApartment({
      ...apt,
      waterShare: newShare,
    });
  };

  // Water receipt data for selected apartment
  const receiptApt = waterReceiptAptId ? apartments.find((a) => a.id === waterReceiptAptId) : null;
  const receiptPay = receiptApt ? currentAssessment.payments[receiptApt.id] : null;
  const receiptAmount = receiptPay?.paidAmount || receiptPay?.dueAmount || 0;

  return (
    <div className="space-y-6">
      <div className={`space-y-6 ${statementAptId || waterReceiptAptId ? 'no-print' : ''}`}>
      {/* Top Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-cyan-600 dark:text-cyan-400 mb-1">
              <Droplet className="w-4 h-4" />
              <span>صندوق وحساب مالي مستقل · عمارة أولاد الملك</span>
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span>حساب فواتير المياه وصيانة المواتير (المقسّمة على الشقق المشتركة)</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              تقسيم فاتورة المياه الشهرية ومصروفات صيانة المواتير على عدد الشقق المشتركة (12 شقة كاملة + نصف اشتراك مدحت عجيب)
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Year & Month Selector */}
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1.5 rounded-xl text-xs font-semibold">
              <span className="text-slate-500 px-1">شهر:</span>
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 font-bold focus:outline-hidden cursor-pointer"
              >
                {months.map((m) => (
                  <option key={m} value={m}>
                    {getArabicMonthName(m)} ({m})
                  </option>
                ))}
              </select>

              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 font-bold focus:outline-hidden cursor-pointer"
              >
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <button
              onClick={() => setIsManageSharesOpen(true)}
              className="px-3 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors"
            >
              <Settings2 className="w-4 h-4 text-cyan-600" />
              <span>إدارة الحصص ({totalWaterShares} حصة)</span>
            </button>
          </div>
        </div>

        {/* 3 Metric Cards for Water */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-5 pt-4 border-t border-slate-100 dark:border-slate-800">
          <div className="bg-cyan-50/70 dark:bg-cyan-950/30 p-3.5 rounded-xl border border-cyan-100 dark:border-cyan-800/40">
            <span className="text-xs text-cyan-800 dark:text-cyan-300 block mb-1">
              الرصيد المتاح بصندوق المياه والمواتير
            </span>
            <span className="text-xl font-black text-cyan-950 dark:text-cyan-200 tabular-nums font-mono">
              {formatCurrency(waterFundBalance)}
            </span>
            <span className="text-[11px] text-cyan-700 dark:text-cyan-400 block mt-0.5">
              صندوق مستقل عن مصاريف العمارة العامة
            </span>
          </div>

          <div className="bg-emerald-50 dark:bg-emerald-950/30 p-3.5 rounded-xl border border-emerald-100 dark:border-emerald-800/40">
            <span className="text-xs text-emerald-800 dark:text-emerald-300 block mb-1">
              إجمالي الاشتراكات المحصلة للمياه
            </span>
            <span className="text-xl font-black text-emerald-700 dark:text-emerald-400 tabular-nums font-mono">
              +{formatCurrency(waterTotalIncome)}
            </span>
            <span className="text-[11px] text-emerald-600 block mt-0.5">
              حصص مسددة من السكان المشتركين
            </span>
          </div>

          <div className="bg-rose-50 dark:bg-rose-950/30 p-3.5 rounded-xl border border-rose-100 dark:border-rose-800/40">
            <span className="text-xs text-rose-800 dark:text-rose-300 block mb-1">
              إجمالي فواتير وصيانة المواتير المنصرفة
            </span>
            <span className="text-xl font-black text-rose-700 dark:text-rose-400 tabular-nums font-mono">
              -{formatCurrency(waterTotalExpenses)}
            </span>
            <span className="text-[11px] text-rose-600 block mt-0.5">
              سداد فواتير شركة مياه القاهرة وقطع الغيار
            </span>
          </div>
        </div>
      </div>

      {/* Primary Section: Monthly Water Bill & Motor Maintenance Divider */}
      <div className="bg-white dark:bg-slate-900 border-2 border-cyan-500/30 dark:border-cyan-600/40 rounded-2xl p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
              <Calculator className="w-5 h-5 text-cyan-600" />
              <span>
                تحديد وتقسيم مصاريف شهر {getArabicMonthName(selectedMonth)} {selectedYear}
              </span>
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              أدخل قيمة فاتورة المياه وقيمة صيانة الموتور؛ ليقوم النظام فوراً باحتساب نصيب كل شقة ومطالبتها
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setActiveSubTab('assessment')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                activeSubTab === 'assessment'
                  ? 'bg-cyan-600 text-white shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
              }`}
            >
              كشف الشهر المحدد
            </button>
            <button
              onClick={() => setActiveSubTab('cumulative_debt')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 ${
                activeSubTab === 'cumulative_debt'
                  ? 'bg-cyan-600 text-white shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
              }`}
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>تجميع مديونيات الشقق حتى تاريخه</span>
            </button>
            <button
              onClick={() => setActiveSubTab('ledger')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                activeSubTab === 'ledger'
                  ? 'bg-cyan-600 text-white shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
              }`}
            >
              سجل حركة الصندوق التاريخي
            </button>
          </div>
        </div>

        {/* Bidirectional Sync Banner */}
        <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-cyan-50/80 dark:bg-cyan-950/50 border border-cyan-200 dark:border-cyan-800/80 rounded-xl text-xs text-cyan-900 dark:text-cyan-200">
          <div className="flex items-center gap-2">
            <ArrowLeftRight className="w-4 h-4 text-cyan-600 shrink-0" />
            <span>
              <strong>ربط متزامن تلقائي:</strong> ما يتم تسجيله في خانات الفاتورة أو الصيانة يسجل تلقائياً كمنصرف في سجل حركة الصندوق، وأي منصرف يتم إدراجه أو حذفه في السجل ينعكس فوراً على تقسيم الشهر والعكس.
            </span>
          </div>
          <span className="hidden md:inline-flex items-center gap-1 text-[11px] font-bold text-cyan-700 dark:text-cyan-400 bg-white dark:bg-slate-800 px-2.5 py-1 rounded-lg border border-cyan-200 dark:border-cyan-700 shrink-0">
            <RefreshCw className="w-3 h-3 text-cyan-600" />
            <span>مربوط متزامناً</span>
          </span>
        </div>

        {/* Input Form for Bill & Maintenance */}
        <form onSubmit={handleSaveAssessment} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* Bill Input */}
            <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-700">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1.5">
                <Droplet className="w-3.5 h-3.5 text-cyan-600" />
                <span>فاتورة المياه الشهرية (جنيه):</span>
              </label>
              <input
                type="number"
                step="1"
                min="0"
                value={billInput}
                onChange={(e) => setBillInput(Number(e.target.value))}
                className="w-full px-3 py-2 text-base font-bold font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                placeholder="0"
                required
              />
              <span className="text-[10px] text-slate-500 block mt-1">فاتورة شركة مياه القاهرة</span>
            </div>

            {/* Maintenance Input */}
            <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-700">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1.5">
                <Wrench className="w-3.5 h-3.5 text-amber-600" />
                <span>مصروفات صيانة المواتير (جنيه):</span>
              </label>
              <input
                type="number"
                step="1"
                min="0"
                value={maintInput}
                onChange={(e) => setMaintInput(Number(e.target.value))}
                className="w-full px-3 py-2 text-base font-bold font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                placeholder="0"
                required
              />
              <span className="text-[10px] text-slate-500 block mt-1">
                لف موتور، فلوماك، سباكة وقطع غيار
              </span>
            </div>

            {/* Total Amount to Divide */}
            <div className="bg-cyan-50/70 dark:bg-cyan-950/40 p-3.5 rounded-xl border border-cyan-200 dark:border-cyan-800/60 flex flex-col justify-between">
              <div>
                <span className="text-xs font-bold text-cyan-900 dark:text-cyan-300 block mb-1">
                  إجمالي المبلغ المطلوب تقسيمه:
                </span>
                <div className="text-2xl font-black text-cyan-950 dark:text-cyan-200 font-mono tabular-nums">
                  {formatCurrency(totalAmountToDivide)}
                </div>
              </div>
              <div className="text-[11px] text-cyan-800 dark:text-cyan-400 font-medium pt-1">
                فاتورة: {billInput} ج + صيانة: {maintInput} ج
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2">
            <div className="flex-1">
              <input
                type="text"
                placeholder="ملاحظات شهرية (مثال: تم إصلاح فلوماك الموتور وسداد فاتورة شركة المياه)"
                value={notesInput}
                onChange={(e) => setNotesInput(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl"
              />
            </div>

            <button
              type="submit"
              className="px-5 py-2.5 bg-cyan-700 hover:bg-cyan-800 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-xs transition-colors shrink-0"
            >
              <Save className="w-4 h-4" />
              <span>حفظ واعتماد التقسيم وترحيل المنصرف</span>
            </button>
          </div>

          {isSavedNotice && (
            <div className="p-2.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-xl text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                تم حفظ وتحديث نصيب الشقق بنجاح، وترحيل الفاتورة ({billInput} ج) والصيانة ({maintInput} ج) تلقائياً إلى سجل حركة الصندوق!
              </span>
            </div>
          )}
        </form>

        {/* Breakdown Calculation Strips */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-xl border border-slate-200/60 dark:border-slate-700">
            <span className="text-xs text-slate-500 block mb-0.5">نصيب الشقة المشتركة (حصة كاملة 1.0):</span>
            <div className="text-xl font-black text-cyan-700 dark:text-cyan-400 tabular-nums font-mono">
              {calculatedCostPerShare.toFixed(2)} ج.م
            </div>
            <span className="text-[10px] text-slate-400 mt-0.5 block">
              مجموع {fullShareApts.length} شقة مشتركة بحصة كاملة
            </span>
          </div>

          <div className="bg-amber-50/70 dark:bg-amber-950/40 p-3.5 rounded-xl border border-amber-200/80 dark:border-amber-800/60">
            <span className="text-xs text-amber-900 dark:text-amber-300 font-bold block mb-0.5">
              نصيب أ/ مدحت عجيب - شقة 203 (نصف اشتراك 0.5):
            </span>
            <div className="text-xl font-black text-amber-800 dark:text-amber-400 tabular-nums font-mono">
              {calculatedHalfCost.toFixed(2)} ج.م
            </div>
            <span className="text-[10px] text-amber-700 dark:text-amber-400 mt-0.5 block">
              نصف اشتراك معتمد ({calculatedCostPerShare.toFixed(2)} ÷ 2)
            </span>
          </div>

          <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-xl border border-slate-200/60 dark:border-slate-700">
            <span className="text-xs text-slate-500 block mb-0.5">الشقق غير المشتركة (0 حصة):</span>
            <div className="text-xl font-black text-slate-400 tabular-nums font-mono">
              0.00 ج.م
            </div>
            <span className="text-[10px] text-slate-400 mt-0.5 block">
              {nonParticipantApts.length} شقق غير مشتركة (عصام، برتي، وجدي، محسن، د/احمد، يوسف صمويل)
            </span>
          </div>
        </div>

        {/* Monthly Collection Summary Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl text-xs">
          <div>
            <span className="text-slate-500 block">إجمالي المطلوب تحصيله للمياه:</span>
            <span className="font-bold text-slate-900 dark:text-white tabular-nums font-mono text-sm">
              {formatCurrency(totalDueThisMonth)}
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">المحصل فعلياً:</span>
            <span className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums font-mono text-sm">
              {formatCurrency(totalCollectedThisMonth)} ({paidCount} شقة)
            </span>
          </div>
          <div>
            <span className="text-slate-500 block">المتبقي المطلوب:</span>
            <span className="font-bold text-rose-600 dark:text-rose-400 tabular-nums font-mono text-sm">
              {formatCurrency(remainingThisMonth)}
            </span>
          </div>
        </div>
      </div>

      {/* Sub-tab 1: Apartment Collection Table */}
      {activeSubTab === 'assessment' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-cyan-600" />
                <span>
                  كشف مطالبات وتحصيل حصة المياه والمواتير لشهر {getArabicMonthName(selectedMonth)} {selectedYear}
                </span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                اضغط على زر الحالة للتبديل بين (تم السداد / غير مسدد) أو اضغط على أيقونة الإيصال لطباعة إيصال سداد مياه رسمي
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 font-semibold border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="py-3 px-4">رقم الشقة</th>
                  <th className="py-3 px-4">الدور</th>
                  <th className="py-3 px-4">اسم الساكن</th>
                  <th className="py-3 px-4">الحصة المقررة</th>
                  <th className="py-3 px-4">المبلغ المطلوب</th>
                  <th className="py-3 px-4">حالة السداد</th>
                  <th className="py-3 px-4">تاريخ ورقم الإيصال</th>
                  <th className="py-3 px-4 text-center">إيصال رسمي</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {apartments.map((apt) => {
                  const pay = currentAssessment.payments[apt.id];
                  const share = apt.waterShare || 0;
                  const isParticipating = share > 0;
                  const due = isParticipating
                    ? pay?.dueAmount || (share === 0.5 ? calculatedHalfCost : calculatedCostPerShare)
                    : 0;
                  const isPaid = pay?.isPaid || false;

                  return (
                    <tr
                      key={apt.id}
                      className={
                        !isParticipating
                          ? 'opacity-60 bg-slate-50/40 dark:bg-slate-800/20'
                          : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors'
                      }
                    >
                      <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white">
                        شقة {apt.unitNumber}
                      </td>
                      <td className="py-3 px-4 text-slate-500">{apt.floorName}</td>
                      <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">
                        {apt.residentName}
                      </td>
                      <td className="py-3 px-4">
                        {share === 1 ? (
                          <span className="text-cyan-700 dark:text-cyan-400 font-bold">
                            حصة كاملة (1.0)
                          </span>
                        ) : share === 0.5 ? (
                          <span className="text-amber-700 dark:text-amber-400 font-bold">
                            نصف اشتراك (0.5)
                          </span>
                        ) : (
                          <span className="text-slate-400">غير مشترك</span>
                        )}
                      </td>

                      <td className="py-3 px-4 font-mono font-bold tabular-nums">
                        {isParticipating ? (
                          <span className="text-slate-900 dark:text-white">{formatCurrency(due)}</span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>

                      {/* Payment Toggle Button */}
                      <td className="py-3 px-4">
                        {isParticipating ? (
                          <button
                            onClick={() => toggleWaterPayment(selectedYear, selectedMonth, apt.id)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                              isPaid
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                                : 'bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800'
                            }`}
                          >
                            {isPaid ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                <span>تم السداد</span>
                              </>
                            ) : (
                              <>
                                <XCircle className="w-3.5 h-3.5 text-rose-600" />
                                <span>غير مسدد</span>
                              </>
                            )}
                          </button>
                        ) : (
                          <span className="text-slate-400 text-[11px]">معفى (غير مشترك)</span>
                        )}
                      </td>

                      <td className="py-3 px-4 font-mono text-[11px] text-slate-500">
                        {isPaid ? (
                          <div>
                            <div>{pay?.paidDate}</div>
                            <div className="text-slate-400 text-[10px]">{pay?.receiptNumber}</div>
                          </div>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>

                      {/* Print Water Receipt Action */}
                      <td className="py-3 px-4 text-center">
                        {isParticipating && (
                          <button
                            onClick={() => setWaterReceiptAptId(apt.id)}
                            className="p-1.5 text-slate-500 hover:text-cyan-700 hover:bg-cyan-50 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                            title="طباعة إيصال سداد مياه ومواتير"
                          >
                            <Receipt className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sub-tab 2: Cumulative Water & Motors Indebtedness To Date */}
      {activeSubTab === 'cumulative_debt' && (() => {
        const cumulativeReport = getCumulativeWaterDebtReport();

        const filteredReport = cumulativeReport.filter((item) => {
          const matchesSearch =
            debtSearch.trim() === '' ||
            item.residentName.toLowerCase().includes(debtSearch.toLowerCase()) ||
            item.unitNumber.includes(debtSearch);

          if (!matchesSearch) return false;

          if (debtFilter === 'indebted') return item.netDebtToDate > 0;
          if (debtFilter === 'paid') return item.isParticipating && item.netDebtToDate <= 0;
          if (debtFilter === 'non_participating') return !item.isParticipating;
          return true;
        });

        const totalCumulativeDue = cumulativeReport.reduce((s, r) => s + r.totalDueToDate, 0);
        const totalCumulativePaid = cumulativeReport.reduce((s, r) => s + r.totalPaidToDate, 0);
        const totalCumulativeDebt = cumulativeReport.reduce((s, r) => s + r.netDebtToDate, 0);
        const indebtedUnitsCount = cumulativeReport.filter((r) => r.netDebtToDate > 0).length;
        const overallCollectionPct =
          totalCumulativeDue > 0 ? ((totalCumulativePaid / totalCumulativeDue) * 100).toFixed(1) : '100';

        const handleExportCumulativeCSV = () => {
          const headers = [
            'رقم الشقة',
            'الدور',
            'اسم الساكن',
            'الحصة المقررة',
            'حالة الاشتراك',
            'إجمالي المستحق حتى تاريخه (ج.م)',
            'إجمالي المسدد حتى تاريخه (ج.م)',
            'صافي المديونية المتبقية (ج.م)',
            'رصيد دائن إضافي (ج.م)',
            'عدد الشهور غير المسددة',
            'تفاصيل الشهور المتأخرة',
          ];

          const rows = cumulativeReport.map((r) => [
            r.unitNumber,
            r.floorName,
            r.residentName,
            r.waterShare === 1 ? 'حصة كاملة (1.0)' : r.waterShare === 0.5 ? 'نصف حصة (0.5)' : 'معفى (0)',
            r.isParticipating ? 'مشترك بالصندوق' : 'غير مشترك',
            r.totalDueToDate,
            r.totalPaidToDate,
            r.netDebtToDate,
            r.excessCredit,
            r.unpaidMonthsCount,
            r.unpaidMonthsLabels.join(' | ') || 'خالص السداد',
          ]);

          downloadCSV(
            `تقرير_تجميع_مديونيات_المياه_والمواتير_حتى_تاريخه_${new Date().toISOString().split('T')[0]}`,
            [headers, ...rows]
          );
        };

        const handleOpenSettleModal = (item: CumulativeWaterDebtReportItem) => {
          setSettleAptId(item.aptId);
          setSettleAmount(item.netDebtToDate > 0 ? item.netDebtToDate : 0);
          setSettleNotes(`سداد مجمع لمديونية المياه والمواتير حتى تاريخ ${formatDateArabic(new Date().toISOString().split('T')[0])}`);
          setSettleDate(new Date().toISOString().split('T')[0]);
        };

        return (
          <div className="space-y-6">
            {/* KPI Cards for Cumulative Debt */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
                <span className="text-xs text-slate-500 block mb-1">إجمالي المستحق حتى تاريخه:</span>
                <div className="text-xl font-black text-slate-900 dark:text-white tabular-nums font-mono">
                  {formatCurrency(totalCumulativeDue)}
                </div>
                <span className="text-[10px] text-slate-400 mt-0.5 block">فواتير وصيانة مواتير جميع الشهور</span>
              </div>

              <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
                <span className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold block mb-1">
                  المحصل فعلياً حتى تاريخه:
                </span>
                <div className="text-xl font-black text-emerald-700 dark:text-emerald-400 tabular-nums font-mono">
                  {formatCurrency(totalCumulativePaid)}
                </div>
                <span className="text-[10px] text-emerald-600 mt-0.5 block">
                  نسبة التحصيل: {overallCollectionPct}%
                </span>
              </div>

              <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/30 dark:bg-rose-950/20 shadow-xs">
                <span className="text-xs text-rose-700 dark:text-rose-400 font-bold block mb-1">
                  صافي المديونيات المتأخرة:
                </span>
                <div className="text-xl font-black text-rose-700 dark:text-rose-400 tabular-nums font-mono">
                  {formatCurrency(totalCumulativeDebt)}
                </div>
                <span className="text-[10px] text-rose-600 mt-0.5 block">مطلوب تحصيلها من الشقق المدينة</span>
              </div>

              <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
                <span className="text-xs text-amber-600 dark:text-amber-400 font-semibold block mb-1">
                  الشقق المدينة حالياً:
                </span>
                <div className="text-xl font-black text-amber-700 dark:text-amber-400 tabular-nums font-mono">
                  {indebtedUnitsCount} <span className="text-xs font-normal text-slate-500">من 21 شقة</span>
                </div>
                <span className="text-[10px] text-amber-600 mt-0.5 block">
                  {cumulativeReport.filter((r) => r.isParticipating && r.netDebtToDate <= 0).length} شقة خالصة السداد
                </span>
              </div>
            </div>

            {/* Filter and Action Bar */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-1 flex-wrap">
                {/* Search Input */}
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
                  <input
                    type="text"
                    value={debtSearch}
                    onChange={(e) => setDebtSearch(e.target.value)}
                    placeholder="بحث برقم الشقة أو اسم الساكن..."
                    className="w-full pl-3 pr-9 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-hidden"
                  />
                  {debtSearch && (
                    <button
                      onClick={() => setDebtSearch('')}
                      className="absolute left-2.5 top-2 text-xs text-slate-400 hover:text-slate-600"
                    >
                      ✕
                    </button>
                  )}
                </div>

                {/* Filter Selector */}
                <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs">
                  <Filter className="w-3.5 h-3.5 text-slate-500 mr-1" />
                  <button
                    onClick={() => setDebtFilter('all')}
                    className={`px-2.5 py-1 rounded-lg font-semibold transition-colors ${
                      debtFilter === 'all'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs font-bold'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    الكل (21)
                  </button>
                  <button
                    onClick={() => setDebtFilter('indebted')}
                    className={`px-2.5 py-1 rounded-lg font-semibold transition-colors ${
                      debtFilter === 'indebted'
                        ? 'bg-rose-600 text-white shadow-xs font-bold'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    المديونيات ({indebtedUnitsCount})
                  </button>
                  <button
                    onClick={() => setDebtFilter('paid')}
                    className={`px-2.5 py-1 rounded-lg font-semibold transition-colors ${
                      debtFilter === 'paid'
                        ? 'bg-emerald-600 text-white shadow-xs font-bold'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    خالصة السداد
                  </button>
                  <button
                    onClick={() => setDebtFilter('non_participating')}
                    className={`px-2.5 py-1 rounded-lg font-semibold transition-colors ${
                      debtFilter === 'non_participating'
                        ? 'bg-slate-600 text-white shadow-xs font-bold'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    غير مشتركة (7)
                  </button>
                </div>
              </div>

              {/* Action Buttons: Print & CSV Export */}
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={handleExportCumulativeCSV}
                  className="px-3 py-2 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                  title="تصدير كشف المديونيات حتى تاريخه بصيغة إكسيل"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>تصدير Excel (CSV)</span>
                </button>
                <button
                  onClick={() => window.print()}
                  className="px-3 py-2 bg-cyan-700 hover:bg-cyan-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                  title="طباعة كشف المديونيات حتى تاريخه بتنسيق رسمي للوحة الإعلانات"
                >
                  <Printer className="w-4 h-4" />
                  <span>طباعة الكشف المجمع</span>
                </button>
              </div>
            </div>

            {/* Main Cumulative Debt Table */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
              <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-cyan-600" />
                    <span>جدول تجميع مديونيات المياه وصيانة المواتير لكل شقة حتى تاريخه</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    مجموع كافة فواتير المياه وصيانة ومستلزمات المواتير المقسمة على الحصص منذ بداية التسجيل وحتى اليوم
                  </p>
                </div>
                <span className="text-xs font-bold text-slate-500 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-lg">
                  معروض: {filteredReport.length} شقة
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 font-semibold border-b border-slate-200 dark:border-slate-700">
                    <tr>
                      <th className="py-3 px-4">رقم الشقة</th>
                      <th className="py-3 px-4">الدور</th>
                      <th className="py-3 px-4">اسم الساكن</th>
                      <th className="py-3 px-4">الحصة المقررة</th>
                      <th className="py-3 px-4">إجمالي المستحق حتى تاريخه</th>
                      <th className="py-3 px-4">إجمالي المسدد</th>
                      <th className="py-3 px-4">صافي المديونية / الحالة</th>
                      <th className="py-3 px-4">الشهور المتأخرة</th>
                      <th className="py-3 px-4 text-center">إجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredReport.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-8 text-center text-slate-400">
                          لا توجد نتائج مطابقة لشروط البحث والتصفية
                        </td>
                      </tr>
                    ) : (
                      filteredReport.map((item) => {
                        const isIndebted = item.netDebtToDate > 0;
                        const hasExcess = item.excessCredit > 0;

                        return (
                          <tr
                            key={item.aptId}
                            className={`transition-colors ${
                              !item.isParticipating
                                ? 'opacity-60 bg-slate-50/40 dark:bg-slate-800/20'
                                : isIndebted
                                ? 'bg-rose-50/20 hover:bg-rose-50/40 dark:hover:bg-rose-950/30'
                                : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                            }`}
                          >
                            <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white">
                              شقة {item.unitNumber}
                            </td>
                            <td className="py-3 px-4 text-slate-500">{item.floorName}</td>
                            <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">
                              {item.residentName}
                            </td>

                            <td className="py-3 px-4">
                              {item.waterShare === 1 ? (
                                <span className="inline-flex items-center gap-1 text-cyan-700 dark:text-cyan-400 font-bold">
                                  <span>حصة كاملة (1.0)</span>
                                </span>
                              ) : item.waterShare === 0.5 ? (
                                <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-bold">
                                  <span>نصف حصة (0.5)</span>
                                </span>
                              ) : (
                                <span className="text-slate-400">معفى (غير مشترك)</span>
                              )}
                            </td>

                            <td className="py-3 px-4 font-mono font-bold tabular-nums">
                              {item.isParticipating ? (
                                <span className="text-slate-900 dark:text-white">
                                  {formatCurrency(item.totalDueToDate)}
                                </span>
                              ) : (
                                <span className="text-slate-400">-</span>
                              )}
                            </td>

                            <td className="py-3 px-4 font-mono font-bold tabular-nums">
                              {item.isParticipating ? (
                                <span className="text-emerald-600 dark:text-emerald-400">
                                  {formatCurrency(item.totalPaidToDate)}
                                </span>
                              ) : (
                                <span className="text-slate-400">-</span>
                              )}
                            </td>

                            {/* Net Debt Status Pill */}
                            <td className="py-3 px-4">
                              {!item.isParticipating ? (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                                  غير مشترك
                                </span>
                              ) : isIndebted ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800 font-mono">
                                  <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                                  <span>مديونية {formatCurrency(item.netDebtToDate)}</span>
                                </span>
                              ) : hasExcess ? (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 font-mono">
                                  دائن +{formatCurrency(item.excessCredit)}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800">
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                  <span>خالص السداد</span>
                                </span>
                              )}
                            </td>

                            {/* Unpaid Months List */}
                            <td className="py-3 px-4">
                              {!item.isParticipating ? (
                                <span className="text-slate-400 text-[11px]">-</span>
                              ) : item.unpaidMonthsLabels.length === 0 ? (
                                <span className="text-emerald-600 dark:text-emerald-400 text-[11px] font-medium">
                                  جميع الشهور مسددة بالكامل
                                </span>
                              ) : (
                                <div className="flex flex-wrap gap-1 max-w-xs">
                                  {item.unpaidMonthsLabels.map((lbl, idx) => (
                                    <span
                                      key={idx}
                                      className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border border-rose-200 dark:border-rose-800"
                                    >
                                      {lbl}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </td>

                            {/* Actions: Settle Debt & View Statement */}
                            <td className="py-3 px-4 text-center">
                              <div className="flex items-center justify-center gap-1">
                                {item.isParticipating && isIndebted && (
                                  <button
                                    onClick={() => handleOpenSettleModal(item)}
                                    className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 shadow-xs transition-colors cursor-pointer"
                                    title="تسجيل سداد مديونية الشقة وترحيلها للصندوق"
                                  >
                                    <CreditCard className="w-3 h-3" />
                                    <span>سداد</span>
                                  </button>
                                )}

                                {item.isParticipating && (
                                  <button
                                    onClick={() => setStatementAptId(item.aptId)}
                                    className="p-1.5 text-slate-500 hover:text-cyan-700 hover:bg-cyan-50 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                                    title="عرض كشف الحساب والشهور التفصيلي"
                                  >
                                    <Eye className="w-4 h-4" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        );
      })()}

      </div>

      {/* Modal: Apartment Month-by-Month Statement (كشف حساب مياه ومواتير تفصيلي للشقة) */}
      {statementAptId && (() => {
        const aptReport = getCumulativeWaterDebtReport().find((r) => r.aptId === statementAptId);
        if (!aptReport) return null;

        return (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto print:static print:inset-auto print:bg-white print:p-0 print:block print:overflow-visible">
            <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-3xl max-w-3xl w-full p-6 shadow-2xl relative my-6 print:shadow-none print:border-none print:rounded-none print:p-0 print:my-0 print:mx-auto">
              <div className="no-print flex items-center justify-between pb-3 mb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                    <Eye className="w-4 h-4 text-cyan-600" />
                    <span>كشف حساب مياه ومواتير تفصيلي - شقة {aptReport.unitNumber} ({aptReport.residentName})</span>
                  </h3>
                  <span className="text-xs text-slate-500">{aptReport.floorName} · الحصة: {aptReport.waterShare === 1 ? 'كاملة (1.0)' : 'نصف اشتراك (0.5)'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => window.print()}
                    className="px-4 py-1.5 bg-cyan-700 hover:bg-cyan-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs"
                  >
                    <Printer className="w-4 h-4" />
                    <span>طباعة الكشف</span>
                  </button>
                  <button
                    onClick={() => setStatementAptId(null)}
                    className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg text-sm"
                  >
                    ✕
                  </button>
                </div>
              </div>

              {/* Statement Content */}
              <div className="print-card space-y-4">
                {/* Printable Header */}
                <div className="hidden print:block border-b-2 border-slate-800 pb-3 mb-3">
                  <div className="flex justify-between items-start text-xs">
                    <div>
                      <span className="block font-bold">عمارة أولاد الملك - 9 شارع القضاعي، الساحل، شبرا مصر</span>
                      <h2 className="text-base font-black">كشف حساب مديونية المياه ومواتير الرفع التفصيلي</h2>
                      <span>الساكن: {aptReport.residentName} · شقة رقم {aptReport.unitNumber} ({aptReport.floorName})</span>
                    </div>
                    <div className="text-left font-mono">
                      <div>التاريخ: {formatDateArabic(new Date().toISOString().split('T')[0])}</div>
                    </div>
                  </div>
                </div>

                {/* Summary Strip */}
                <div className="grid grid-cols-3 gap-3 p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl text-xs">
                  <div>
                    <span className="text-slate-500 block">إجمالي المستحق حتى تاريخه:</span>
                    <span className="font-bold text-slate-900 dark:text-white tabular-nums font-mono text-sm">
                      {formatCurrency(aptReport.totalDueToDate)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">المسدد فعلياً:</span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums font-mono text-sm">
                      {formatCurrency(aptReport.totalPaidToDate)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">صافي المديونية المتبقية:</span>
                    <span className="font-bold text-rose-600 dark:text-rose-400 tabular-nums font-mono text-sm">
                      {formatCurrency(aptReport.netDebtToDate)}
                    </span>
                  </div>
                </div>

                {/* Monthly Detailed Breakdown Table */}
                <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded-xl">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold border-b border-slate-200 dark:border-slate-700">
                      <tr>
                        <th className="py-2.5 px-3">الشهر</th>
                        <th className="py-2.5 px-3">فاتورة العمارة</th>
                        <th className="py-2.5 px-3">صيانة المواتير</th>
                        <th className="py-2.5 px-3">إجمالي الشهر</th>
                        <th className="py-2.5 px-3">سعر الحصة</th>
                        <th className="py-2.5 px-3">المستحق على الشقة</th>
                        <th className="py-2.5 px-3">المسدد</th>
                        <th className="py-2.5 px-3">المتبقي</th>
                        <th className="py-2.5 px-3">الحالة والإيصال</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {aptReport.monthsBreakdown.map((mb, idx) => (
                        <tr key={idx} className={mb.remainingDue > 0.01 ? 'bg-rose-50/20' : 'hover:bg-slate-50/50'}>
                          <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white">
                            {mb.monthLabel}
                          </td>
                          <td className="py-2.5 px-3 font-mono">{formatCurrency(mb.billAmount)}</td>
                          <td className="py-2.5 px-3 font-mono">{formatCurrency(mb.maintenanceAmount)}</td>
                          <td className="py-2.5 px-3 font-mono font-bold">{formatCurrency(mb.totalMonthExpenses)}</td>
                          <td className="py-2.5 px-3 font-mono text-slate-500">{mb.costPerShare.toFixed(2)} ج</td>
                          <td className="py-2.5 px-3 font-mono font-bold text-slate-900 dark:text-white">
                            {formatCurrency(mb.dueAmount)}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-emerald-600 font-semibold">
                            {formatCurrency(mb.paidAmount)}
                          </td>
                          <td className="py-2.5 px-3 font-mono font-bold text-rose-600">
                            {formatCurrency(mb.remainingDue)}
                          </td>
                          <td className="py-2.5 px-3">
                            {mb.isPaid ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>مسدد {mb.paidDate ? `(${mb.paidDate})` : ''}</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600">
                                <AlertTriangle className="w-3 h-3" />
                                <span>غير مسدد</span>
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="no-print flex justify-end gap-2 pt-3">
                  {aptReport.netDebtToDate > 0 && (
                    <button
                      onClick={() => {
                        setStatementAptId(null);
                        setSettleAptId(aptReport.aptId);
                        setSettleAmount(aptReport.netDebtToDate);
                        setSettleNotes(`سداد مجمع لمديونية مياه ومواتير حتى تاريخ ${formatDateArabic(new Date().toISOString().split('T')[0])}`);
                        setSettleDate(new Date().toISOString().split('T')[0]);
                      }}
                      className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs"
                    >
                      <CreditCard className="w-4 h-4" />
                      <span>سداد المديونية الآن ({formatCurrency(aptReport.netDebtToDate)})</span>
                    </button>
                  )}
                  <button
                    onClick={() => setStatementAptId(null)}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                  >
                    إغلاق
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Modal: Settle Debt (تسجيل سداد مديونية مياه مجمعة حتى تاريخه) */}
      {settleAptId && (() => {
        const aptReport = getCumulativeWaterDebtReport().find((r) => r.aptId === settleAptId);
        if (!aptReport) return null;

        const handleConfirmSettle = (e: React.FormEvent) => {
          e.preventDefault();
          if (settleAmount <= 0) return;
          recordCumulativeWaterPayment(settleAptId, settleAmount, settleNotes, settleDate);
          setIsSettlingSuccess(true);
          setTimeout(() => {
            setIsSettlingSuccess(false);
            setSettleAptId(null);
          }, 1500);
        };

        return (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
              <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                <CreditCard className="w-5 h-5 text-rose-600" />
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    سداد مديونية مياه ومواتير حتى تاريخه
                  </h3>
                  <span className="text-xs text-slate-500">
                    شقة {aptReport.unitNumber} - {aptReport.residentName} ({aptReport.floorName})
                  </span>
                </div>
              </div>

              {/* Debt Overview Card */}
              <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/80 rounded-xl space-y-1">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-rose-800 dark:text-rose-300 font-semibold">إجمالي المديونية المستحقة:</span>
                  <span className="font-mono font-bold text-sm text-rose-900 dark:text-rose-200">
                    {formatCurrency(aptReport.netDebtToDate)}
                  </span>
                </div>
                <div className="text-[11px] text-rose-700 dark:text-rose-400">
                  تشمل الشهور: {aptReport.unpaidMonthsLabels.join(' + ') || 'متأخرات عامة'}
                </div>
              </div>

              <form onSubmit={handleConfirmSettle} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    المبلغ المسدد الآن (جنيه):
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="1"
                    max={aptReport.netDebtToDate * 2}
                    value={settleAmount}
                    onChange={(e) => setSettleAmount(Number(e.target.value))}
                    className="w-full px-3 py-2 text-base font-mono font-bold bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
                    required
                  />
                  <div className="flex items-center justify-between text-[11px] text-slate-500 mt-1">
                    <button
                      type="button"
                      onClick={() => setSettleAmount(aptReport.netDebtToDate)}
                      className="text-cyan-600 hover:underline cursor-pointer font-semibold"
                    >
                      سداد كامل المديونية ({aptReport.netDebtToDate} ج)
                    </button>
                    <span>سداد أقدم الشهور أولاً (FIFO)</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      تاريخ السداد:
                    </label>
                    <input
                      type="date"
                      value={settleDate}
                      onChange={(e) => setSettleDate(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      الجهة / المحصل:
                    </label>
                    <input
                      type="text"
                      defaultValue="أمين صندوق المياه"
                      readOnly
                      className="w-full px-3 py-2 text-xs bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    ملاحظات وسند السداد:
                  </label>
                  <input
                    type="text"
                    value={settleNotes}
                    onChange={(e) => setSettleNotes(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
                  />
                </div>

                {isSettlingSuccess && (
                  <div className="p-2.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-xl text-xs flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>تم تسجيل السداد وترحيل الإيصال لصندوق المياه بنجاح!</span>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setSettleAptId(null)}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-xs cursor-pointer flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>تأكيد السداد وترحيل الإيصال</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Sub-tab 3: Complete Water Fund Ledger */}
      {activeSubTab === 'ledger' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-cyan-600" />
              <span>سجل حركة الصندوق التاريخية (الوارد والمنصرف لمياه الشرب ومواتير المياه)</span>
            </h3>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setIsAddIncomeOpen(true)}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1 shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>تسجيل وارد مياه</span>
              </button>
              <button
                onClick={() => setIsAddExpenseOpen(true)}
                className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1 shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>تسجيل منصرف</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 font-semibold border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="py-3 px-4">التاريخ</th>
                  <th className="py-3 px-4">النوع</th>
                  <th className="py-3 px-4">البند والتفاصيل</th>
                  <th className="py-3 px-4">رقم الإيصال / الفاتورة</th>
                  <th className="py-3 px-4">المبلغ</th>
                  <th className="py-3 px-4 text-center">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {waterLedger.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      لا توجد حركات مسجلة في صندوق المياه حتى الآن
                    </td>
                  </tr>
                ) : (
                  waterLedger.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300">
                        {item.date}
                      </td>
                      <td className="py-3 px-4">
                        {item.type === 'income' ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-bold">
                            <ArrowDownRight className="w-3.5 h-3.5" />
                            <span>وارد اشتراك</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-rose-700 dark:text-rose-400 font-bold">
                            <ArrowUpRight className="w-3.5 h-3.5" />
                            <span>منصرف صيانة/فاتورة</span>
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                          <span>{item.title}</span>
                          {item.assessmentField === 'bill' && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-100 text-cyan-800 dark:bg-cyan-950/70 dark:text-cyan-300 border border-cyan-300">
                              مرتبط بفاتورة {item.month ? `${item.month}/${item.year}` : 'الشهر'}
                            </span>
                          )}
                          {item.assessmentField === 'maintenance' && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 border border-amber-300">
                              مرتبط بصيانة {item.month ? `${item.month}/${item.year}` : 'الشهر'}
                            </span>
                          )}
                          {item.assessmentField === 'payment' && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 border border-emerald-300">
                              سداد حصة {item.month ? `${item.month}/${item.year}` : 'الشهر'}
                            </span>
                          )}
                        </div>
                        {item.description && (
                          <div className="text-[11px] text-slate-500 mt-0.5">{item.description}</div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-500">
                        {item.receiptNumber || '-'}
                      </td>
                      <td className="py-3 px-4 font-mono font-bold tabular-nums">
                        <span
                          className={
                            item.type === 'income'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }
                        >
                          {item.type === 'income' ? '+' : '-'}
                          {formatCurrency(item.amount)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={() => handleOpenEdit(item)}
                            className="p-1.5 text-slate-400 hover:text-cyan-600 hover:bg-cyan-50 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                            title="تعديل الحركة والمزامنة"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => setItemToDelete(item)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                            title="حذف الحركة"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: Water Payment Receipt (Printable Voucher) */}
      {receiptApt && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto print:static print:inset-auto print:bg-white print:p-0 print:block print:overflow-visible">
          <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-3xl max-w-lg w-full p-6 shadow-2xl relative my-6 print:shadow-none print:border-none print:rounded-none print:p-0 print:my-0 print:mx-auto">
            <div className="no-print flex items-center justify-between pb-3 mb-3 border-b border-slate-100 dark:border-slate-800">
              <span className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                <Receipt className="w-4 h-4 text-cyan-600" />
                معاينة إيصال سداد مياه ومواتير
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="px-4 py-1.5 bg-cyan-700 hover:bg-cyan-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs"
                >
                  <Printer className="w-4 h-4" />
                  <span>طباعة الإيصال</span>
                </button>
                <button
                  onClick={() => setWaterReceiptAptId(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Printable Receipt Card */}
            <div className="print-card bg-white text-slate-900 p-6 rounded-2xl border-2 border-slate-800 space-y-4">
              <div className="border-b-2 border-slate-800 pb-3 flex justify-between items-start">
                <div>
                  <span className="text-xs text-slate-600 block">عمارة أولاد الملك - شبرا مصر</span>
                  <h3 className="font-black text-base text-slate-900">
                    صندوق حساب المياه ومواتير الرفع
                  </h3>
                  <span className="text-xs text-slate-600 block">
                    سند تحصيل حصة مياه وصيانة مواتير
                  </span>
                </div>
                <div className="text-left font-mono text-xs">
                  <div className="font-bold text-slate-900">
                    {receiptPay?.receiptNumber || `WREC-${selectedYear}${selectedMonth}-${receiptApt.unitNumber}`}
                  </div>
                  <div className="text-slate-500 mt-1">
                    {formatDateArabic(receiptPay?.paidDate || new Date().toISOString().split('T')[0])}
                  </div>
                </div>
              </div>

              <div className="space-y-3 text-xs leading-relaxed">
                <div className="flex justify-between border-b border-dashed border-slate-300 pb-1.5">
                  <span className="text-slate-600">وصلنا من السيد:</span>
                  <span className="font-bold text-slate-900">{receiptApt.residentName}</span>
                </div>

                <div className="grid grid-cols-2 gap-4 border-b border-dashed border-slate-300 pb-1.5">
                  <div className="flex gap-2">
                    <span className="text-slate-600">شقة رقم:</span>
                    <span className="font-bold font-mono">{receiptApt.unitNumber}</span>
                  </div>
                  <div className="flex gap-2">
                    <span className="text-slate-600">الحصة:</span>
                    <span className="font-bold">
                      {receiptApt.waterShare === 1 ? 'حصة كاملة (1.0)' : 'نصف اشتراك (0.5)'}
                    </span>
                  </div>
                </div>

                <div className="flex justify-between border-b border-dashed border-slate-300 pb-1.5">
                  <span className="text-slate-600">عن شهر:</span>
                  <span className="font-bold text-slate-900">
                    {getArabicMonthName(selectedMonth)} {selectedYear}
                  </span>
                </div>

                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <div className="flex justify-between font-bold text-slate-700 pb-1 border-b border-slate-200 text-xs">
                    <span>بيان الحصة المقسمة:</span>
                    <span className="font-mono">{formatCurrency(receiptAmount)}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 pt-1">
                    شاملة حصة فاتورة المياه العمومية وصيانة المواتير ومستلزمات التشغيل
                  </div>
                </div>

                <div className="p-2.5 bg-amber-50 rounded-xl border border-amber-200 text-xs">
                  <span className="text-amber-900 block font-semibold mb-0.5">المبلغ بالحروف:</span>
                  <span className="font-bold text-slate-900 text-xs">
                    {tafqeetArabic(receiptAmount)}
                  </span>
                </div>
              </div>

              <div className="pt-6 border-t-2 border-slate-800 flex justify-between text-xs">
                <div className="text-center w-36">
                  <span className="block text-slate-500 mb-6">توقيع الساكن</span>
                  <div className="border-t border-dotted border-slate-400 pt-1">....................</div>
                </div>
                <div className="text-center w-40">
                  <span className="block font-bold text-slate-800 mb-6">أمين صندوق المياه</span>
                  <div className="border-t border-dotted border-slate-400 pt-1 font-semibold">
                    اتحاد الشاغلين
                  </div>
                </div>
              </div>
            </div>

            <div className="no-print mt-4 flex justify-end gap-2">
              <button
                onClick={() => setWaterReceiptAptId(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
              >
                إغلاق
              </button>
              <button
                onClick={() => window.print()}
                className="px-5 py-2 bg-cyan-700 hover:bg-cyan-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs"
              >
                <Printer className="w-4 h-4" />
                <span>طباعة الإيصال</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Manage Water Shares for all Apartments */}
      {isManageSharesOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full p-6 shadow-2xl my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Users className="w-5 h-5 text-cyan-600" />
                  <span>إدارة الشقق المشتركة وحصص المياه والمواتير</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  12 شقة مشتركة كاملة + نصف اشتراك مدحت عجيب (شقة 203) = 12.5 حصة
                </p>
              </div>
              <button
                onClick={() => setIsManageSharesOpen(false)}
                className="text-xs font-bold text-slate-500 hover:text-slate-800 px-2 py-1"
              >
                إغلاق
              </button>
            </div>

            <div className="overflow-y-auto max-h-[60vh] mt-4 divide-y divide-slate-100 dark:divide-slate-800">
              {apartments.map((apt) => (
                <div key={apt.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">
                      شقة {apt.unitNumber} - {apt.residentName}
                    </div>
                    <div className="text-[11px] text-slate-500">{apt.floorName}</div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => handleUpdateWaterShare(apt, 1)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                        apt.waterShare === 1
                          ? 'bg-cyan-600 text-white shadow-xs font-bold'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      حصة كاملة (1.0)
                    </button>

                    <button
                      onClick={() => handleUpdateWaterShare(apt, 0.5)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                        apt.waterShare === 0.5
                          ? 'bg-amber-600 text-white shadow-xs font-bold'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      نصف حصة (0.5)
                    </button>

                    <button
                      onClick={() => handleUpdateWaterShare(apt, 0)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                        (apt.waterShare || 0) === 0
                          ? 'bg-rose-600 text-white shadow-xs font-bold'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      غير مشترك (0)
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                إجمالي الحصص الحالية: {totalWaterShares} حصة
              </span>
              <button
                onClick={() => setIsManageSharesOpen(false)}
                className="px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-xl"
              >
                تم والانتهاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Add Expense (فاتورة أو صيانة) */}
      {isAddExpenseOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white mb-4">
              تسجيل منصرف لحساب المياه والمواتير
            </h3>

            <form onSubmit={handleAddExpense} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  بيان المنصرف:
                </label>
                <input
                  type="text"
                  placeholder="مثال: فاتورة مياه عمومية / تصليح فلوماك الموتور / لف موتور"
                  value={expenseTitle}
                  onChange={(e) => setExpenseTitle(e.target.value)}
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
                    step="1"
                    value={expenseAmount}
                    onChange={(e) => setExpenseAmount(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    التصنيف:
                  </label>
                  <select
                    value={expenseCategory}
                    onChange={(e) => setExpenseCategory(e.target.value as any)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
                  >
                    <option value="bill">فاتورة مياه عمومية (ترحل لخانة الفاتورة)</option>
                    <option value="motor_repair">صيانة وتصليح موتور (ترحل لخانة الصيانة)</option>
                    <option value="spare_parts">قطع غيار وفلوماك (صيانة مواتير)</option>
                    <option value="technician">مصنعية سباك / فني (صيانة مواتير)</option>
                    <option value="electricity">كهرباء الموتور</option>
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
                    value={expenseDate}
                    onChange={(e) => setExpenseDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    رقم الفاتورة / الإيصال:
                  </label>
                  <input
                    type="text"
                    placeholder="W-2026-..."
                    value={expenseReceipt}
                    onChange={(e) => setExpenseReceipt(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="p-2.5 bg-cyan-50 dark:bg-cyan-950/40 border border-cyan-200 dark:border-cyan-800/60 rounded-xl text-[11px] text-cyan-800 dark:text-cyan-300 flex items-center gap-1.5">
                <ArrowLeftRight className="w-3.5 h-3.5 text-cyan-600 shrink-0" />
                <span>سيتم ترحيل هذا المنصرف تلقائياً إلى خانات تقسيم مصاريف الشهر وإعادة احتساب نصيب الشقق.</span>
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
                  تسجيل المنصرف
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add Income */}
      {isAddIncomeOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white mb-4">
              تسجيل توريد / وارد لصندوق المياه
            </h3>

            <form onSubmit={handleAddIncome} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  الشقة الموردة:
                </label>
                <select
                  value={incomeAptId}
                  onChange={(e) => setIncomeAptId(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
                >
                  <option value="">توريد عام / أخرى</option>
                  {apartments.map((apt) => (
                    <option key={apt.id} value={apt.id}>
                      شقة {apt.unitNumber} - {apt.residentName} (حصة: {apt.waterShare})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    المبلغ (جنيه):
                  </label>
                  <input
                    type="number"
                    step="1"
                    value={incomeAmount}
                    onChange={(e) => setIncomeAmount(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    التاريخ:
                  </label>
                  <input
                    type="date"
                    value={incomeDate}
                    onChange={(e) => setIncomeDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
                    required
                  />
                </div>
              </div>

              <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 rounded-xl text-[11px] text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>إذا تم تحديد شقة موردة، فسيتم تعليم الشقة كمسددة تلقائياً في كشف الشهر المعني.</span>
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
                  تسجيل الوارد
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Edit Ledger Transaction */}
      {itemToEdit && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <Edit className="w-5 h-5 text-cyan-600" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                تعديل حركة في صندوق المياه والمواتير
              </h3>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  عنوان البند:
                </label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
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
                    step="1"
                    min="0"
                    value={editAmount}
                    onChange={(e) => setEditAmount(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    التصنيف:
                  </label>
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value as any)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
                  >
                    <option value="bill">فاتورة مياه عمومية (تربط بخانة الفاتورة)</option>
                    <option value="motor_repair">صيانة مواتير (تربط بخانة الصيانة)</option>
                    <option value="spare_parts">قطع غيار وفلوماك (صيانة)</option>
                    <option value="technician">مصنعية سباك / فني (صيانة)</option>
                    <option value="subscription">سداد اشتراك شقة</option>
                    <option value="electricity">كهرباء الموتور</option>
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
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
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
                    value={editReceipt}
                    onChange={(e) => setEditReceipt(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  ملاحظات وتفاصيل إضافية:
                </label>
                <textarea
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  rows={2}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
                />
              </div>

              <div className="p-2.5 bg-cyan-50 dark:bg-cyan-950/40 border border-cyan-200 dark:border-cyan-800/60 rounded-xl text-[11px] text-cyan-800 dark:text-cyan-300 flex items-center gap-1.5">
                <ArrowLeftRight className="w-3.5 h-3.5 text-cyan-600 shrink-0" />
                <span>سيتم تحديث خانات تقسيم مصاريف الشهر المعني تلقائياً عند حفظ التعديل.</span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setItemToEdit(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold text-white bg-cyan-700 hover:bg-cyan-800 rounded-xl shadow-xs"
                >
                  حفظ التعديلات والمزامنة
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
                تأكيد حذف حركة من صندوق المياه
              </h4>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              هل أنت متأكد من حذف حركة{' '}
              <span className="font-bold text-slate-900 dark:text-white">"{itemToDelete.title}"</span>{' '}
              بقيمة{' '}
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
                  deleteWaterLedgerItem(itemToDelete.id);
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
    </div>
  );
};
