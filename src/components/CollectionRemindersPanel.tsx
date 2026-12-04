import React, { useState, useMemo } from 'react';
import {
  BellRing,
  CalendarClock,
  Banknote,
  CheckCircle2,
  Copy,
  Receipt,
  ChevronDown,
  ChevronUp,
  ArrowLeft,
  AlertTriangle,
  Clock,
  Sparkles,
  Check,
} from 'lucide-react';
import { useBuilding } from '../context/BuildingContext';
import { formatCurrency, getArabicMonthName, checkDepositMaturity } from '../utils/arabicNumbers';
import { ActiveTab } from './Header';

interface CollectionRemindersPanelProps {
  setActiveTab: (tab: ActiveTab) => void;
  onRenewDeposit: (depositId: string) => void;
  onOpenReceiptModalForApt: (aptId: string) => void;
}

type ReminderFilter = 'all' | 'subscriptions' | 'deposits';

const SNOOZE_STORAGE_KEY = 'omda_reminders_snoozed_date';

export const CollectionRemindersPanel: React.FC<CollectionRemindersPanelProps> = ({
  setActiveTab,
  onRenewDeposit,
  onOpenReceiptModalForApt,
}) => {
  const {
    settings,
    apartments,
    deposits,
    selectedYear,
    selectedMonth,
    setSelectedYear,
    setSelectedMonth,
    calculateMonthlyDue,
    getPaymentForApt,
    recordPayment,
  } = useBuilding();

  const today = new Date();
  const todayDateKey = today.toISOString().split('T')[0];

  const [filter, setFilter] = useState<ReminderFilter>('all');
  const [isSnoozedToday, setIsSnoozedToday] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SNOOZE_STORAGE_KEY) === todayDateKey;
    } catch {
      return false;
    }
  });
  const [showAllUnpaid, setShowAllUnpaid] = useState(false);
  const [toastText, setToastText] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastText(msg);
    setTimeout(() => {
      setToastText((prev) => (prev === msg ? null : prev));
    }, 3000);
  };

  const handleToggleSnooze = (snooze: boolean) => {
    setIsSnoozedToday(snooze);
    try {
      if (snooze) {
        localStorage.setItem(SNOOZE_STORAGE_KEY, todayDateKey);
      } else {
        localStorage.removeItem(SNOOZE_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  };

  // Calendar context for upcoming monthly due reminder
  const todayYear = today.getFullYear();
  const todayMonth = today.getMonth() + 1;
  const todayDay = today.getDate();
  const daysInTodayMonth = new Date(todayYear, todayMonth, 0).getDate();
  const daysUntilNextMonth = daysInTodayMonth - todayDay + 1;
  const isNextMonthApproaching = daysUntilNextMonth <= 7;
  const nextMonth = todayMonth === 12 ? 1 : todayMonth + 1;
  const nextMonthYear = todayMonth === 12 ? todayYear + 1 : todayYear;

  // 1. Deposits approaching renewal (<= 60 days) or already matured
  const depositReminders = useMemo(() => {
    return deposits
      .filter((d) => d.status !== 'liquidated')
      .map((deposit) => ({
        deposit,
        status: checkDepositMaturity(deposit.maturityDate),
        monthlyYield: (deposit.principal * (deposit.annualRate / 100)) / 12,
      }))
      .filter((item) => item.status.isMatured || item.status.isUrgentAlert || item.status.isApproaching)
      .sort((a, b) => a.status.daysRemaining - b.status.daysRemaining);
  }, [deposits]);

  // 2. Unpaid & overdue monthly subscriptions for selected month + prior months in selectedYear
  const { unpaidApartments, totalCurrentMonthRemaining, totalPriorOverdue } = useMemo(() => {
    let currentRemSum = 0;
    let priorOverdueSum = 0;

    const list = apartments
      .map((apt) => {
        const due = calculateMonthlyDue(apt, selectedYear, selectedMonth);
        const pay = getPaymentForApt(apt.id, selectedYear, selectedMonth);
        const currentRemaining = pay.isPaid ? 0 : Math.max(0, due - (pay.paidAmount || 0));

        const priorMonths: number[] = [];
        let priorRemaining = 0;
        for (let m = 1; m < selectedMonth; m++) {
          const mDue = calculateMonthlyDue(apt, selectedYear, m);
          const mPay = getPaymentForApt(apt.id, selectedYear, m);
          if (!mPay.isPaid) {
            const rem = Math.max(0, mDue - (mPay.paidAmount || 0));
            if (rem > 0) {
              priorMonths.push(m);
              priorRemaining += rem;
            }
          }
        }

        currentRemSum += currentRemaining;
        priorOverdueSum += priorRemaining;

        return {
          apt,
          due,
          paidAmount: pay.paidAmount || 0,
          currentRemaining,
          priorMonths,
          priorRemaining,
          totalRemaining: currentRemaining + priorRemaining,
        };
      })
      .filter((item) => item.totalRemaining > 0)
      .sort((a, b) => {
        if (b.priorMonths.length !== a.priorMonths.length) {
          return b.priorMonths.length - a.priorMonths.length;
        }
        if (b.totalRemaining !== a.totalRemaining) {
          return b.totalRemaining - a.totalRemaining;
        }
        return a.apt.unitNumber.localeCompare(b.apt.unitNumber, 'ar');
      });

    return {
      unpaidApartments: list,
      totalCurrentMonthRemaining: currentRemSum,
      totalPriorOverdue: priorOverdueSum,
    };
  }, [apartments, selectedYear, selectedMonth, calculateMonthlyDue, getPaymentForApt]);

  // 3. Upcoming next month total due preview (when approaching end of calendar month)
  const nextMonthSummary = useMemo(() => {
    let expectedTotal = 0;
    let unpaidCount = 0;
    apartments.forEach((apt) => {
      const due = calculateMonthlyDue(apt, nextMonthYear, nextMonth);
      const pay = getPaymentForApt(apt.id, nextMonthYear, nextMonth);
      if (!pay.isPaid) {
        expectedTotal += Math.max(0, due - (pay.paidAmount || 0));
        unpaidCount++;
      }
    });
    return { expectedTotal, unpaidCount };
  }, [apartments, nextMonthYear, nextMonth, calculateMonthlyDue, getPaymentForApt]);

  const urgentDepositsCount = depositReminders.filter(
    (d) => d.status.isMatured || d.status.isUrgentAlert
  ).length;
  const totalSubscriptionAlerts = unpaidApartments.length + (isNextMonthApproaching ? 1 : 0);
  const totalRemindersCount = depositReminders.length + unpaidApartments.length + (isNextMonthApproaching ? 1 : 0);

  const handleQuickCollect = (aptId: string, amountToCollect: number, residentName: string) => {
    if (amountToCollect <= 0) return;
    recordPayment({
      aptId,
      year: selectedYear,
      month: selectedMonth,
      amount: amountToCollect,
      notes: `تحصيل عبر التذكير التلقائي - ${getArabicMonthName(selectedMonth)} ${selectedYear}`,
    });
    showToast(`تم تسجيل سداد شقة (${residentName}) لشهر ${getArabicMonthName(selectedMonth)} بنجاح.`);
    onOpenReceiptModalForApt(aptId);
  };

  const handleCopySingleReminder = async (
    unitNumber: string,
    residentName: string,
    currentRemaining: number,
    priorMonths: number[],
    priorRemaining: number
  ) => {
    const monthLabel = `${getArabicMonthName(selectedMonth)} ${selectedYear}`;
    const lines = [
      `تحية طيبة أ/ ${residentName} (شقة ${unitNumber}) — ${settings.buildingName}`,
      `تذكير ودي بسداد اشتراك شهر ${monthLabel}: ${formatCurrency(currentRemaining)}`,
    ];
    if (priorMonths.length > 0 && priorRemaining > 0) {
      lines.push(
        `بالإضافة إلى متأخرات سابقة (${priorMonths.map(getArabicMonthName).join('، ')}): ${formatCurrency(priorRemaining)}`
      );
      lines.push(`الإجمالي المطلوب: ${formatCurrency(currentRemaining + priorRemaining)}`);
    }
    lines.push('شكراً لتعاونكم المستمر.');

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      showToast(`تم نسخ رسالة التذكير الخاصة بشقة ${unitNumber}.`);
    } catch {
      showToast('تعذر النسخ التلقائي إلى الحافظة.');
    }
  };

  const handleCopyGroupSummary = async () => {
    if (unpaidApartments.length === 0) return;
    const monthLabel = `${getArabicMonthName(selectedMonth)} ${selectedYear}`;
    const header = `تذكير تحصيل اشتراكات ${settings.buildingName} — شهر ${monthLabel}:`;
    const body = unpaidApartments
      .map((item) => {
        const extra =
          item.priorMonths.length > 0
            ? ` (+ متأخرات ${item.priorMonths.length} شهر: ${item.priorRemaining.toLocaleString()} ج)`
            : '';
        return `• شقة ${item.apt.unitNumber} (${item.apt.residentName}): ${item.currentRemaining.toLocaleString()} ج${extra}`;
      })
      .join('\n');
    const footer = `إجمالي المتبقي للشهر: ${formatCurrency(totalCurrentMonthRemaining)}`;

    try {
      await navigator.clipboard.writeText(`${header}\n${body}\n${footer}`);
      showToast('تم نسخ كشف التذكير الجماعي لجميع الشقق غير المسددة.');
    } catch {
      showToast('تعذر النسخ التلقائي إلى الحافظة.');
    }
  };

  const handleJumpToNextMonth = () => {
    setSelectedYear(nextMonthYear);
    setSelectedMonth(nextMonth);
    setActiveTab('subscriptions');
  };

  // Snoozed compact bar
  if (isSnoozedToday && totalRemindersCount > 0) {
    return (
      <div className="bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
          <BellRing className="w-4 h-4 text-amber-600 shrink-0" />
          <span className="font-semibold">
            نظام التذكير التلقائي:
          </span>
          <span>
            يوجد <strong>{unpaidApartments.length}</strong> شقة مستحقة التحصيل
            {depositReminders.length > 0 && (
              <>
                {' '}و <strong>{depositReminders.length}</strong> وديعة قريبة من التجديد
              </>
            )}
          </span>
        </div>
        <button
          onClick={() => handleToggleSnooze(false)}
          className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
        >
          <span>عرض التذكيرات</span>
          <ChevronDown className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  // Everything settled & no approaching deposits
  if (totalRemindersCount === 0) {
    return (
      <div className="bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/50 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 rounded-xl shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-sm text-emerald-950 dark:text-emerald-200">
              التحصيل مكتمل ولا توجد استحقاقات قريبة
            </h3>
            <p className="text-xs text-emerald-700 dark:text-emerald-400">
              تم تحصيل 100% من اشتراكات شهر {getArabicMonthName(selectedMonth)} {selectedYear}، وجميع الودائع البنكية سارية لأكثر من 60 يوماً.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const displayedUnpaid = showAllUnpaid ? unpaidApartments : unpaidApartments.slice(0, 6);
  const showSubscriptionsSection = filter === 'all' || filter === 'subscriptions';
  const showDepositsSection = filter === 'all' || filter === 'deposits';

  return (
    <section className="bg-white dark:bg-slate-900 border border-amber-300/80 dark:border-amber-800/60 rounded-2xl p-5 shadow-xs space-y-4">
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-start gap-3">
          <div className="p-2.5 bg-amber-500/15 text-amber-600 dark:text-amber-400 rounded-xl shrink-0">
            <BellRing className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-bold text-base text-slate-900 dark:text-white">
                نظام التذكير التلقائي لتحسين التحصيل المالي
              </h3>
              <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300">
                {totalRemindersCount} تنبيه نشط
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              متابعة فورية للشقق المستحقة لشهر {getArabicMonthName(selectedMonth)} {selectedYear} ومواعيد تجديد الشهادات البنكية
            </p>
          </div>
        </div>

        {/* Filter & Snooze Controls */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            onClick={() => setFilter('all')}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              filter === 'all'
                ? 'bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            الكل ({totalRemindersCount})
          </button>
          <button
            onClick={() => setFilter('subscriptions')}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              filter === 'subscriptions'
                ? 'bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            الاشتراكات ({totalSubscriptionAlerts})
          </button>
          <button
            onClick={() => setFilter('deposits')}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              filter === 'deposits'
                ? 'bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            الودائع ({depositReminders.length})
          </button>
          <button
            onClick={() => handleToggleSnooze(true)}
            className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 cursor-pointer"
            title="طي شريط التذكير مؤقتاً لليوم"
          >
            <span>إخفاء لليوم</span>
            <ChevronUp className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Inline Toast Feedback */}
      {toastText && (
        <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toastText}</span>
        </div>
      )}

      {/* Deposit Renewal Reminders Section */}
      {showDepositsSection && depositReminders.length > 0 && (
        <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/50 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-sm text-amber-950 dark:text-amber-200">
              <Banknote className="w-4 h-4 text-amber-600" />
              <span>تذكير تجديد الشهادات والودائع البنكية</span>
              {urgentDepositsCount > 0 && (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300">
                  {urgentDepositsCount} عاجل / منتهي
                </span>
              )}
            </div>
            <button
              onClick={() => setActiveTab('deposits')}
              className="text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>إدارة كل الودائع</span>
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {depositReminders.map(({ deposit, status, monthlyYield }) => (
              <div
                key={deposit.id}
                className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-amber-200/80 dark:border-amber-800/50 flex items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white">
                      {deposit.name}
                    </span>
                    <span className="text-[11px] font-mono font-bold text-amber-700 dark:text-amber-400">
                      ({deposit.principal.toLocaleString()} ج)
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 flex-wrap">
                    <span>الاستحقاق: {deposit.maturityDate}</span>
                    <span>·</span>
                    <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                      عائد شهري: {monthlyYield.toLocaleString('ar-EG', { maximumFractionDigits: 0 })} ج
                    </span>
                  </div>
                  <div>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold ${
                        status.isMatured || status.isUrgentAlert
                          ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300'
                          : 'bg-yellow-100 text-yellow-900 dark:bg-yellow-950/60 dark:text-yellow-300'
                      }`}
                    >
                      {status.isMatured || status.isUrgentAlert ? (
                        <AlertTriangle className="w-3 h-3" />
                      ) : (
                        <Clock className="w-3 h-3" />
                      )}
                      <span>{status.statusText}</span>
                    </span>
                  </div>
                </div>
                <button
                  onClick={() => onRenewDeposit(deposit.id)}
                  className="px-3 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold shrink-0 cursor-pointer transition-colors"
                >
                  تجديد الآن
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Subscriptions Collection & Upcoming Due Reminders Section */}
      {showSubscriptionsSection && (
        <div className="space-y-3">
          {/* Proactive Next Month Approaching Banner */}
          {isNextMonthApproaching && (
            <div className="p-3.5 rounded-2xl bg-cyan-50/80 dark:bg-cyan-950/25 border border-cyan-200 dark:border-cyan-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <Sparkles className="w-4 h-4 text-cyan-600 dark:text-cyan-400 mt-0.5 shrink-0" />
                <div className="text-xs">
                  <span className="font-bold text-cyan-950 dark:text-cyan-200 block">
                    اقترب موعد استحقاق اشتراكات شهر {getArabicMonthName(nextMonth)} {nextMonthYear} (خلال{' '}
                    {daysUntilNextMonth} {daysUntilNextMonth === 1 ? 'يوم' : 'أيام'})
                  </span>
                  <span className="text-cyan-800 dark:text-cyan-300">
                    متاح للتحصيل: {nextMonthSummary.unpaidCount} شقة بإجمالي مستحق{' '}
                    <strong className="tabular-nums">{formatCurrency(nextMonthSummary.expectedTotal)}</strong>
                  </span>
                </div>
              </div>
              <button
                onClick={handleJumpToNextMonth}
                className="px-3 py-1.5 bg-cyan-600 hover:bg-cyan-700 text-white rounded-xl text-xs font-bold shrink-0 flex items-center gap-1 cursor-pointer transition-colors"
              >
                <span>بدء تحصيل {getArabicMonthName(nextMonth)}</span>
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Unpaid / Overdue Apartments for Selected Month */}
          {unpaidApartments.length > 0 ? (
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white flex-wrap">
                    <CalendarClock className="w-4 h-4 text-rose-600" />
                    <span>
                      شقق لم تسدد اشتراك {getArabicMonthName(selectedMonth)} {selectedYear} ({unpaidApartments.length} شقة)
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    متبقي للشهر الحالي:{' '}
                    <strong className="text-rose-600 dark:text-rose-400 tabular-nums">
                      {formatCurrency(totalCurrentMonthRemaining)}
                    </strong>
                    {totalPriorOverdue > 0 && (
                      <>
                        {' '}· متأخرات أشهر سابقة في {selectedYear}:{' '}
                        <strong className="text-amber-700 dark:text-amber-400 tabular-nums">
                          {formatCurrency(totalPriorOverdue)}
                        </strong>
                      </>
                    )}
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    onClick={handleCopyGroupSummary}
                    className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                    title="نسخ كشف المتبقي لإرساله على جروب العمارة"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>نسخ كشف تذكير جماعي</span>
                  </button>
                  <button
                    onClick={() => setActiveTab('subscriptions')}
                    className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 dark:bg-amber-500 dark:hover:bg-amber-600 text-white dark:text-slate-950 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <span>فتح جدول الاشتراكات</span>
                    <ArrowLeft className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {displayedUnpaid.map((item) => (
                  <div
                    key={item.apt.id}
                    className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[11px] font-bold text-slate-800 dark:text-slate-200">
                          شقة {item.apt.unitNumber}
                        </span>
                        <span className="font-bold text-xs text-slate-900 dark:text-white truncate">
                          {item.apt.residentName}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-400 flex items-center gap-2 flex-wrap">
                        <span>
                          المتبقي للشهر:{' '}
                          <strong className="text-rose-600 dark:text-rose-400 tabular-nums">
                            {formatCurrency(item.currentRemaining)}
                          </strong>
                        </span>
                        {item.priorMonths.length > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300 font-semibold text-[10px]">
                            + متأخرات {item.priorMonths.length} شهر ({item.priorRemaining.toLocaleString()} ج)
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() =>
                          handleCopySingleReminder(
                            item.apt.unitNumber,
                            item.apt.residentName,
                            item.currentRemaining,
                            item.priorMonths,
                            item.priorRemaining
                          )
                        }
                        className="p-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg cursor-pointer transition-colors"
                        title="نسخ رسالة تذكير للساكن"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      {item.currentRemaining > 0 && (
                        <button
                          onClick={() =>
                            handleQuickCollect(
                              item.apt.id,
                              item.currentRemaining,
                              item.apt.residentName
                            )
                          }
                          className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                          title="تسجيل سداد الشهر وإصدار إيصال فوري"
                        >
                          <Receipt className="w-3 h-3" />
                          <span>تحصيل</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {unpaidApartments.length > 6 && (
                <div className="flex justify-center pt-1">
                  <button
                    onClick={() => setShowAllUnpaid((prev) => !prev)}
                    className="px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 rounded-lg cursor-pointer flex items-center gap-1"
                  >
                    {showAllUnpaid ? (
                      <>
                        <span>عرض أقل</span>
                        <ChevronUp className="w-3.5 h-3.5" />
                      </>
                    ) : (
                      <>
                        <span>عرض كل الشقق المتبقية ({unpaidApartments.length - 6} إضافية)</span>
                        <ChevronDown className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          ) : (
            filter === 'subscriptions' && (
              <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/50 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  جميع الشقق الـ {apartments.length} مسددة بالكامل لشهر {getArabicMonthName(selectedMonth)} {selectedYear}.
                </span>
              </div>
            )
          )}
        </div>
      )}
    </section>
  );
};
