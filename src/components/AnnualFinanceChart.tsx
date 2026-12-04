import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { BarChart3, TrendingUp } from 'lucide-react';
import { useBuilding } from '../context/BuildingContext';
import { formatCurrency, getArabicMonthName } from '../utils/arabicNumbers';

type ChartViewMode = 'subscriptions_vs_expenses' | 'cashflow_trend';
type ExpenseScope = 'general' | 'combined';

interface MonthlyChartPoint {
  month: number;
  monthName: string;
  subscriptionsDue: number;
  subscriptionsCollected: number;
  depositYields: number;
  generalExpenses: number;
  waterExpenses: number;
  totalExpenses: number;
  totalInflow: number;
  netMonthly: number;
  collectionRate: number;
}

const formatCompactAxis = (value: number): string => {
  if (Math.abs(value) >= 1000) {
    return `${(value / 1000).toFixed(value % 1000 === 0 ? 0 : 1)}ك`;
  }
  return String(value);
};

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number;
    color?: string;
    dataKey?: string;
    payload?: MonthlyChartPoint;
  }>;
  label?: string;
  selectedYear: number;
}

const CustomArabicTooltip: React.FC<CustomTooltipProps> = ({
  active,
  payload,
  label,
  selectedYear,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;

  return (
    <div
      dir="rtl"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-3.5 shadow-lg text-xs min-w-[220px] space-y-2"
    >
      <div className="font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-1.5 flex items-center justify-between gap-4">
        <span>
          {label} {selectedYear}
        </span>
        {point && (
          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
            تحصيل {point.collectionRate}%
          </span>
        )}
      </div>

      <div className="space-y-1.5">
        {payload.map((entry, idx) => (
          <div key={idx} className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <span
                className="w-2.5 h-2.5 rounded-xs shrink-0"
                style={{ backgroundColor: entry.color || '#64748b' }}
              />
              <span>{entry.name}:</span>
            </div>
            <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
              {formatCurrency(Number(entry.value || 0))}
            </span>
          </div>
        ))}
      </div>

      {point && (
        <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px]">
          <span className="text-slate-500 dark:text-slate-400">عوائد الودائع بالشهر:</span>
          <span className="font-mono font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
            {formatCurrency(point.depositYields)}
          </span>
        </div>
      )}
    </div>
  );
};

export const AnnualFinanceChart: React.FC = () => {
  const {
    apartments,
    generalLedger,
    waterLedger,
    selectedYear,
    calculateMonthlyDue,
    getPaymentForApt,
  } = useBuilding();

  const [viewMode, setViewMode] = useState<ChartViewMode>('subscriptions_vs_expenses');
  const [expenseScope, setExpenseScope] = useState<ExpenseScope>('general');

  const chartData = useMemo<MonthlyChartPoint[]>(() => {
    const isOpeningItem = (id: string, title: string) =>
      id.startsWith('gl-open-') || title.includes('رصيد افتتاحي');

    return Array.from({ length: 12 }, (_, idx) => {
      const month = idx + 1;
      const ymPrefix = `${selectedYear}-${String(month).padStart(2, '0')}`;

      // 1. Subscriptions due & collected across all apartments for this month
      let subscriptionsDue = 0;
      let subscriptionsCollected = 0;
      apartments.forEach((apt) => {
        const due = calculateMonthlyDue(apt, selectedYear, month);
        const pay = getPaymentForApt(apt.id, selectedYear, month);
        subscriptionsDue += due;
        if (pay.isPaid) {
          subscriptionsCollected += pay.paidAmount || due;
        } else if (pay.paidAmount > 0) {
          subscriptionsCollected += pay.paidAmount;
        }
      });

      // 2. General Ledger expenses & deposit yields / other income for this month
      let generalExpenses = 0;
      let depositYields = 0;
      let otherGeneralIncome = 0;

      generalLedger.forEach((item) => {
        if (!item.date || !item.date.startsWith(ymPrefix)) return;
        if (isOpeningItem(item.id, item.title)) return;
        if (item.type === 'expense') {
          generalExpenses += Number(item.amount || 0);
        } else if (item.type === 'income') {
          if (item.category === 'deposit_return') {
            depositYields += Number(item.amount || 0);
          } else if (item.category !== 'subscription') {
            otherGeneralIncome += Number(item.amount || 0);
          }
        }
      });

      // 3. Water Ledger expenses for this month
      let waterExpenses = 0;
      waterLedger.forEach((item) => {
        if (item.type !== 'expense') return;
        const matchesMonth =
          item.year && item.month
            ? item.year === selectedYear && item.month === month
            : Boolean(item.date && item.date.startsWith(ymPrefix));
        if (matchesMonth) {
          waterExpenses += Number(item.amount || 0);
        }
      });

      const activeExpenses =
        expenseScope === 'combined' ? generalExpenses + waterExpenses : generalExpenses;
      const totalInflow = subscriptionsCollected + depositYields + otherGeneralIncome;
      const netMonthly = +(totalInflow - activeExpenses).toFixed(2);
      const collectionRate =
        subscriptionsDue > 0
          ? Math.min(100, Math.round((subscriptionsCollected / subscriptionsDue) * 100))
          : 0;

      return {
        month,
        monthName: getArabicMonthName(month),
        subscriptionsDue: +subscriptionsDue.toFixed(2),
        subscriptionsCollected: +subscriptionsCollected.toFixed(2),
        depositYields: +depositYields.toFixed(2),
        generalExpenses: +generalExpenses.toFixed(2),
        waterExpenses: +waterExpenses.toFixed(2),
        totalExpenses: +activeExpenses.toFixed(2),
        totalInflow: +totalInflow.toFixed(2),
        netMonthly,
        collectionRate,
      };
    });
  }, [apartments, generalLedger, waterLedger, selectedYear, expenseScope, calculateMonthlyDue, getPaymentForApt]);

  const annualSummary = useMemo(() => {
    const totalCollected = chartData.reduce((s, d) => s + d.subscriptionsCollected, 0);
    const totalDue = chartData.reduce((s, d) => s + d.subscriptionsDue, 0);
    const totalExpenses = chartData.reduce((s, d) => s + d.totalExpenses, 0);
    const totalYields = chartData.reduce((s, d) => s + d.depositYields, 0);
    return {
      totalCollected,
      totalDue,
      totalExpenses,
      totalYields,
      netWithYields: totalCollected + totalYields - totalExpenses,
    };
  }, [chartData]);

  return (
    <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-amber-600 shrink-0" />
            <span>التطور السنوي لتحصيل الاشتراكات والمصروفات ({selectedYear})</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            مقارنة شهرية بين الاشتراكات المحصلة والمطلوبة وإجمالي المصروفات وعوائد الودائع على مدار 12 شهراً
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Expense Scope Segmented Toggle */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs">
            <button
              onClick={() => setExpenseScope('general')}
              className={`px-2.5 py-1.5 font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                expenseScope === 'general'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              الصندوق العام
            </button>
            <button
              onClick={() => setExpenseScope('combined')}
              className={`px-2.5 py-1.5 font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                expenseScope === 'combined'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              الصندوق العام + المياه
            </button>
          </div>

          {/* Chart Type Segmented Toggle */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs">
            <button
              onClick={() => setViewMode('subscriptions_vs_expenses')}
              className={`px-3 py-1.5 font-semibold rounded-md transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                viewMode === 'subscriptions_vs_expenses'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>أعمدة المقارنة</span>
            </button>
            <button
              onClick={() => setViewMode('cashflow_trend')}
              className={`px-3 py-1.5 font-semibold rounded-md transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                viewMode === 'cashflow_trend'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>منحنى التدفق الشامل</span>
            </button>
          </div>
        </div>
      </div>

      {/* Annual Summary Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-3 px-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 text-xs">
        <div>
          <span className="text-slate-500 dark:text-slate-400 block">
            إجمالي الاشتراكات المحصلة ({selectedYear})
          </span>
          <div className="text-base font-black text-emerald-700 dark:text-emerald-400 font-mono tabular-nums mt-0.5">
            {formatCurrency(annualSummary.totalCollected)}
          </div>
          <span className="text-[11px] text-slate-400 tabular-nums">
            من أصل {formatCurrency(annualSummary.totalDue)} مطلوب سنوياً
          </span>
        </div>

        <div>
          <span className="text-slate-500 dark:text-slate-400 block">
            إجمالي المصروفات ({expenseScope === 'combined' ? 'العام + المياه' : 'الصندوق العام'})
          </span>
          <div className="text-base font-black text-rose-600 dark:text-rose-400 font-mono tabular-nums mt-0.5">
            {formatCurrency(annualSummary.totalExpenses)}
          </div>
          <span className="text-[11px] text-slate-400 tabular-nums">
            عوائد الودائع المضافة: {formatCurrency(annualSummary.totalYields)}
          </span>
        </div>

        <div>
          <span className="text-slate-500 dark:text-slate-400 block">
            صافي حركة العام (الاشتراكات + العوائد - المصروفات)
          </span>
          <div
            className={`text-base font-black font-mono tabular-nums mt-0.5 ${
              annualSummary.netWithYields >= 0
                ? 'text-slate-900 dark:text-white'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {annualSummary.netWithYields >= 0 ? '+' : ''}
            {formatCurrency(annualSummary.netWithYields)}
          </div>
          <span className="text-[11px] text-slate-400">
            بدون احتساب الرصيد الافتتاحي المحوّل
          </span>
        </div>
      </div>

      {/* Recharts Canvas */}
      <div className="w-full h-[320px]" dir="ltr">
        <ResponsiveContainer width="100%" height="100%">
          {viewMode === 'subscriptions_vs_expenses' ? (
            <ComposedChart
              data={chartData}
              margin={{ top: 10, right: 12, left: 4, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
              <XAxis
                dataKey="monthName"
                tick={{ fill: '#64748b', fontSize: 11 }}
                axisLine={{ stroke: '#cbd5e1' }}
                tickLine={false}
              />
              <YAxis
                tickFormatter={formatCompactAxis}
                tick={{ fill: '#64748b', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                width={46}
              />
              <Tooltip
                content={<CustomArabicTooltip selectedYear={selectedYear} />}
                cursor={{ fill: 'rgba(148, 163, 184, 0.12)' }}
              />
              <Legend
                wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }}
                iconType="circle"
              />
              <Bar
                dataKey="subscriptionsCollected"
                name="الاشتراكات المحصلة"
                fill="#10b981"
                radius={[6, 6, 0, 0]}
                maxBarSize={26}
              />
              <Bar
                dataKey="totalExpenses"
                name={
                  expenseScope === 'combined'
                    ? 'المصروفات (العام + المياه)'
                    : 'مصروفات الصندوق العام'
                }
                fill="#e11d48"
                radius={[6, 6, 0, 0]}
                maxBarSize={26}
              />
              <Line
                type="monotone"
                dataKey="subscriptionsDue"
                name="المطلوب من الاشتراكات"
                stroke="#d97706"
                strokeWidth={2.5}
                strokeDasharray="5 4"
                dot={{ r: 3, fill: '#d97706' }}
                activeDot={{ r: 5 }}
              />
            </ComposedChart>
          ) : (
            <AreaChart
              data={chartData}
              margin={{ top: 10, right: 12, left: 4, bottom: 4 }}
            >
              <defs>
                <linearGradient id="inflowGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#0891b2" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#0891b2" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="expenseGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#e11d48" stopOpacity={0.24} />
                  <stop offset="95%" stopColor="#e11d48" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
              <XAxis
                dataKey="monthName"
                tick={{ fill: '#64748b', fontSize: 11 }}
                axisLine={{ stroke: '#cbd5e1' }}
                tickLine={false}
              />
              <YAxis
                tickFormatter={formatCompactAxis}
                tick={{ fill: '#64748b', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                width={46}
              />
              <Tooltip content={<CustomArabicTooltip selectedYear={selectedYear} />} />
              <Legend
                wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }}
                iconType="circle"
              />
              <Area
                type="monotone"
                dataKey="totalInflow"
                name="إجمالي التدفق الداخل (اشتراكات + عوائد)"
                stroke="#0891b2"
                strokeWidth={2.5}
                fill="url(#inflowGrad)"
              />
              <Area
                type="monotone"
                dataKey="totalExpenses"
                name={
                  expenseScope === 'combined'
                    ? 'إجمالي المصروفات (العام + المياه)'
                    : 'مصروفات الصندوق العام'
                }
                stroke="#e11d48"
                strokeWidth={2.5}
                fill="url(#expenseGrad)"
              />
            </AreaChart>
          )}
        </ResponsiveContainer>
      </div>
    </section>
  );
};
