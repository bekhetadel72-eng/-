import React from 'react';
import {
  Wallet,
  Droplet,
  Banknote,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ArrowUpRight,
  ArrowDownRight,
  Building,
  RotateCw,
  Receipt,
  Users,
  FileText,
  ArrowLeft,
} from 'lucide-react';
import { useBuilding } from '../context/BuildingContext';
import { formatCurrency, getArabicMonthName, checkDepositMaturity } from '../utils/arabicNumbers';
import { ActiveTab } from './Header';
import { ReportType } from './ReportsManager';
import { CollectionRemindersPanel } from './CollectionRemindersPanel';
import { AnnualFinanceChart } from './AnnualFinanceChart';

interface DashboardOverviewProps {
  setActiveTab: (tab: ActiveTab) => void;
  onRenewDeposit: (depositId: string) => void;
  onOpenReceiptModalForApt: (aptId: string) => void;
  onOpenReport?: (reportType: ReportType) => void;
}

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({
  setActiveTab,
  onRenewDeposit,
  onOpenReceiptModalForApt,
  onOpenReport,
}) => {
  const {
    settings,
    apartments,
    deposits,
    selectedYear,
    selectedMonth,
    calculateMonthlyDue,
    getPaymentForApt,
    totalDepositsPrincipal,
    totalDepositsMonthlyYield,
    waterFundBalance,
    generalFundBalance,
    generalTotalIncome,
    generalTotalExpenses,
    generalTotalSubscriptionsIncome,
    generalTotalDepositYieldsIncome,
  } = useBuilding();

  // Calculate monthly collection for selected month
  let totalDueThisMonth = 0;
  let totalCollectedThisMonth = 0;
  let paidCount = 0;

  apartments.forEach((apt) => {
    const due = calculateMonthlyDue(apt, selectedYear, selectedMonth);
    const pay = getPaymentForApt(apt.id, selectedYear, selectedMonth);
    totalDueThisMonth += due;
    if (pay.isPaid) {
      totalCollectedThisMonth += pay.paidAmount || due;
      paidCount++;
    } else if (pay.paidAmount > 0) {
      totalCollectedThisMonth += pay.paidAmount;
    }
  });

  const collectionPercent = totalDueThisMonth > 0 ? Math.round((totalCollectedThisMonth / totalDueThisMonth) * 100) : 0;
  const remainingThisMonth = Math.max(0, totalDueThisMonth - totalCollectedThisMonth);

  return (
    <div className="space-y-6">
      {/* Automatic Collection & Deposit Renewal Reminders */}
      <CollectionRemindersPanel
        setActiveTab={setActiveTab}
        onRenewDeposit={onRenewDeposit}
        onOpenReceiptModalForApt={onOpenReceiptModalForApt}
      />

      {/* Hero Welcome / Building Title */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-600 dark:text-amber-400 mb-1">
              <Building className="w-4 h-4" />
              <span>منظومة الحسابات المعتمدة · شبرا مصر</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              {settings.buildingName} - 9 ش القضاعي، الساحل
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              عمارة سكنية مكونة من 7 طوابق متكررة (21 وحدة سكنية) · حسابات الاشتراكات وصندوق المياه والودائع البنكية لشهر{' '}
              <span className="font-bold text-slate-800 dark:text-slate-200">
                {getArabicMonthName(selectedMonth)} {selectedYear}
              </span>
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setActiveTab('subscriptions')}
              className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs sm:text-sm font-semibold transition-colors flex items-center gap-2 shadow-xs"
            >
              <Receipt className="w-4 h-4" />
              <span>جدول الاشتراكات</span>
            </button>
            <button
              onClick={() => setActiveTab('water')}
              className="px-4 py-2.5 bg-cyan-600 hover:bg-cyan-700 text-white rounded-xl text-xs sm:text-sm font-semibold transition-colors flex items-center gap-2 shadow-xs"
            >
              <Droplet className="w-4 h-4" />
              <span>صندوق المياه</span>
            </button>
          </div>
        </div>
      </div>

      {/* 4 Main KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: General Fund */}
        <div
          onClick={() => setActiveTab('general')}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 hover:border-slate-300 dark:hover:border-slate-700 transition-all cursor-pointer shadow-xs group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">رصيد الصندوق العام</span>
            <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center group-hover:scale-105 transition-transform">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div
              className={`text-xl sm:text-2xl font-black tracking-tight tabular-nums ${
                generalFundBalance >= 0
                  ? 'text-slate-900 dark:text-white'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {formatCurrency(generalFundBalance)}
            </div>
            <div className="flex items-center gap-2 mt-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold tabular-nums">
                +{formatCurrency(generalTotalIncome)}
              </span>
              <span>وارد</span>
              <span className="text-slate-300">·</span>
              <span className="text-rose-600 dark:text-rose-400 font-semibold tabular-nums">
                -{formatCurrency(generalTotalExpenses)}
              </span>
              <span>منصرف</span>
            </div>
            <div className="mt-1 text-[11px] text-emerald-700 dark:text-emerald-400 font-medium tabular-nums">
              شامل {formatCurrency(generalTotalDepositYieldsIncome)} عوائد ودائع +{' '}
              {formatCurrency(generalTotalSubscriptionsIncome)} اشتراكات
            </div>
          </div>
        </div>

        {/* KPI 2: Water & Motors Fund */}
        <div
          onClick={() => setActiveTab('water')}
          className="bg-white dark:bg-slate-900 border border-cyan-200/80 dark:border-cyan-900/40 rounded-2xl p-5 hover:border-cyan-400 dark:hover:border-cyan-700 transition-all cursor-pointer shadow-xs group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-cyan-800 dark:text-cyan-300">صندوق المياه والمواتير (المستقل)</span>
            <div className="w-9 h-9 rounded-xl bg-cyan-50 dark:bg-cyan-950/60 text-cyan-600 dark:text-cyan-400 flex items-center justify-center group-hover:scale-105 transition-transform">
              <Droplet className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-xl sm:text-2xl font-black tracking-tight text-cyan-950 dark:text-cyan-200 tabular-nums">
              {formatCurrency(waterFundBalance)}
            </div>
            <div className="flex items-center gap-2 mt-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="text-cyan-700 dark:text-cyan-300 font-semibold">12 شقة + نصف حصة مدحت عجيب</span>
            </div>
          </div>
        </div>

        {/* KPI 3: Bank Deposits Principal */}
        <div
          onClick={() => setActiveTab('deposits')}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 hover:border-slate-300 dark:hover:border-slate-700 transition-all cursor-pointer shadow-xs group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">إجمالي الودائع البنكية</span>
            <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center group-hover:scale-105 transition-transform">
              <Banknote className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white tabular-nums">
              {formatCurrency(totalDepositsPrincipal)}
            </div>
            <div className="flex items-center gap-1.5 mt-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-slate-800 dark:text-slate-200">4 شهادات</span>
              <span>· بالبنك الأهلي المصري</span>
            </div>
          </div>
        </div>

        {/* KPI 4: Monthly Deposit Yield */}
        <div
          onClick={() => setActiveTab('deposits')}
          className="bg-white dark:bg-slate-900 border border-emerald-200/80 dark:border-emerald-900/40 rounded-2xl p-5 hover:border-emerald-400 dark:hover:border-emerald-700 transition-all cursor-pointer shadow-xs group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">عائد الودائع الشهري</span>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center group-hover:scale-105 transition-transform">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-xl sm:text-2xl font-black tracking-tight text-emerald-700 dark:text-emerald-400 tabular-nums">
              {formatCurrency(totalDepositsMonthlyYield)}
            </div>
            <div className="flex items-center gap-1.5 mt-2 text-xs text-slate-500 dark:text-slate-400">
              <span>يصرف شهرياً ويوزع على المستحقين</span>
            </div>
          </div>
        </div>
      </div>

      {/* Monthly Collection Progress Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
              <span>متابعة تحصيل اشتراكات شهر {getArabicMonthName(selectedMonth)} {selectedYear}</span>
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                {paidCount} من {apartments.length} شقة مسددة
              </span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              الشقق الأربعة الثابتة (عصام، محسن، د/احمد، د/سمير): 200 ج · باقي الشقق: {selectedMonth <= 2 && selectedYear === 2026 ? '293.75 ج' : '150 ج'}
            </p>
          </div>
          <div className="text-left font-mono text-sm font-bold text-slate-800 dark:text-slate-200">
            {collectionPercent}% تم التحصيل
          </div>
        </div>

        {/* Progress Track */}
        <div className="w-full h-3 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-amber-500 to-emerald-500 rounded-full transition-all duration-500"
            style={{ width: `${collectionPercent}%` }}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-4 pt-4 border-t border-slate-100 dark:border-slate-800">
          <div>
            <span className="text-xs text-slate-500 dark:text-slate-400">إجمالي المطلوب تحصيله:</span>
            <div className="text-base font-bold text-slate-900 dark:text-white tabular-nums">
              {formatCurrency(totalDueThisMonth)}
            </div>
          </div>
          <div>
            <span className="text-xs text-slate-500 dark:text-slate-400">تم تحصيله فعلياً:</span>
            <div className="text-base font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {formatCurrency(totalCollectedThisMonth)}
            </div>
          </div>
          <div>
            <span className="text-xs text-slate-500 dark:text-slate-400">المتبقي المطلوب:</span>
            <div className="text-base font-bold text-rose-600 dark:text-rose-400 tabular-nums">
              {formatCurrency(remainingThisMonth)}
            </div>
          </div>
        </div>
      </div>

      {/* Annual Subscriptions & Expenses Chart (Recharts) */}
      <AnnualFinanceChart />

      {/* Quick Reports Card */}
      <div className="bg-gradient-to-r from-slate-900 via-cyan-950 to-slate-900 text-white rounded-2xl p-5 shadow-sm border border-cyan-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-white/10 rounded-xl text-cyan-300 shrink-0">
            <FileText className="w-6 h-6" />
          </div>
          <div>
            <h3 className="font-bold text-sm sm:text-base">مركز التقارير المالية والطباعة المعتمدة</h3>
            <p className="text-xs text-slate-300 mt-0.5">
              توليد وطباعة التقارير المالية الشهرية، كشوفات حساب الشقق والمتأخرات، ومحفظة شهادات البنك الأهلي وتصديرها لإكسيل (CSV).
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <button
            onClick={() =>
              onOpenReport ? onOpenReport('annual_general_fund') : setActiveTab('reports')
            }
            className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 shrink-0 transition-colors cursor-pointer shadow-xs"
          >
            <Wallet className="w-3.5 h-3.5" />
            <span>التقرير السنوي للصندوق العام</span>
          </button>
          <button
            onClick={() =>
              onOpenReport ? onOpenReport('annual_water_fund') : setActiveTab('reports')
            }
            className="px-4 py-2.5 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 shrink-0 transition-colors cursor-pointer shadow-xs"
          >
            <Droplet className="w-3.5 h-3.5" />
            <span>التقرير السنوي للمياه والمواتير</span>
          </button>
          <button
            onClick={() => setActiveTab('reports')}
            className="px-4 py-2.5 bg-cyan-700 hover:bg-cyan-600 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 shrink-0 transition-colors cursor-pointer shadow-xs"
          >
            <span>عرض التقارير والطباعة</span>
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Two Column Layout: Quick Structure Overview + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Box 1: Rules & Tenants Quick Card */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-amber-500" />
              <span>قواعد الاشتراكات والعمارة الأساسية</span>
            </h3>
            <button
              onClick={() => setActiveTab('apartments')}
              className="text-xs text-amber-600 dark:text-amber-400 hover:underline font-semibold"
            >
              عرض الـ 21 شقة
            </button>
          </div>

          <div className="mt-4 space-y-3 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60">
              <span className="font-bold text-slate-900 dark:text-white block mb-1">
                1. الشقق الأربعة ذات الاشتراك الثابت (200 ج):
              </span>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                عصام فتحي (702)، محسن أبو فيلو (103)، د/ أحمد محمد (101)، د / سمير (501). تدفع 200 جنيهاً شهرياً ثابتاً ولا تشترك في الودائع الكبرى.
              </p>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60">
              <span className="font-bold text-slate-900 dark:text-white block mb-1">
                2. باقي الشقق (17 شقة):
              </span>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                شهري يناير وفبراير 2026 تدفع 293.75 جنيهاً، وبداية من شهر مارس 2026 تدفع 150 جنيهاً شهرياً. تشترك في وديعة الـ 250 ألف ووديعة الـ 85 ألف.
              </p>
            </div>

            <div className="p-3 rounded-xl bg-cyan-50/50 dark:bg-cyan-950/20 border border-cyan-200/60 dark:border-cyan-800/60">
              <span className="font-bold text-cyan-900 dark:text-cyan-300 block mb-1">
                3. حساب المياه والمواتير المستقل:
              </span>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                يشترك فيه 12 شقة بحصة كاملة، و<span className="font-bold text-cyan-700 dark:text-cyan-400">مدحت عجيب (شقة 203) بنصف اشتراك</span> (0.5 حصة). الشقق غير المشتركة: (عصام، برتي، وجدي، محسن، د/احمد، يوسف صمويل).
              </p>
            </div>

            <div className="p-3 rounded-xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-800/60">
              <span className="font-bold text-amber-900 dark:text-amber-300 block mb-1">
                4. الودائع البنكية وتنبيه التجديد:
              </span>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                يحتسب النظام تنبيهاً ذكياً قبل نهاية أي شهادة استثمار بشهر كامل (30 يوماً) ليتمكن أمين الصندوق من مراجعة البنك الأهلي المصري وتجديدها في الموعد.
              </p>
            </div>
          </div>
        </div>

        {/* Box 2: Quick List of Deposits and Remaining Time */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <Banknote className="w-4 h-4 text-emerald-500" />
              <span>موقف الشهادات والودائع البنكية القائمة</span>
            </h3>
            <button
              onClick={() => setActiveTab('deposits')}
              className="text-xs text-emerald-600 dark:text-emerald-400 hover:underline font-semibold"
            >
              إدارة الودائع
            </button>
          </div>

          <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
            {deposits.map((dep) => {
              const status = checkDepositMaturity(dep.maturityDate);
              const monthlyYield = (dep.principal * (dep.annualRate / 100)) / 12;

              return (
                <div key={dep.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white">
                          {dep.name}
                        </span>
                        <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          {dep.annualRate}% {dep.isVariableRate ? '(متغير)' : ''}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {dep.bankName} - {dep.branch} · تستحق: {dep.maturityDate}
                      </p>
                    </div>

                    <div className="text-left shrink-0">
                      <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white tabular-nums font-mono">
                        {dep.principal.toLocaleString()} ج
                      </div>
                      <div className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                        {monthlyYield.toLocaleString('ar-EG', { maximumFractionDigits: 0 })} ج/شهر
                      </div>
                    </div>
                  </div>

                  <div className="mt-2 flex items-center justify-between text-xs">
                    <span className={`px-2 py-0.5 rounded-md font-medium text-xs ${status.badgeClass}`}>
                      {status.statusText}
                    </span>
                    {status.isUrgentAlert && (
                      <button
                        onClick={() => onRenewDeposit(dep.id)}
                        className="text-xs text-amber-600 hover:text-amber-700 font-bold underline cursor-pointer"
                      >
                        تجديد الشهادة
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
