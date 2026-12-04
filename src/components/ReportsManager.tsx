import React, { useState } from 'react';
import {
  FileText,
  Printer,
  FileSpreadsheet,
  Calendar,
  Building2,
  DollarSign,
  Droplet,
  Banknote,
  Users,
  CheckCircle2,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Filter,
  Check,
  Wallet,
  TrendingUp,
} from 'lucide-react';
import { useBuilding } from '../context/BuildingContext';
import {
  formatCurrency,
  getArabicMonthName,
  formatDateArabic,
  downloadCSV,
  checkDepositMaturity,
  tafqeetArabic,
} from '../utils/arabicNumbers';

export type ReportType =
  | 'monthly_summary'
  | 'annual_general_fund'
  | 'annual_water_fund'
  | 'apartments_arrears'
  | 'deposits_yields'
  | 'water_fund'
  | 'official_expenses_2026';

interface ReportsManagerProps {
  initialReport?: ReportType;
}

const GENERAL_CATEGORY_LABELS: Record<string, string> = {
  doorman_salary: 'مرتبات الحارس والعيديات',
  elevator: 'صيانة وقطع غيار المصعد (الأسانسير)',
  stair_electricity: 'كهرباء السلم والمواتير والإنارة',
  maintenance: 'أعمال صيانة عامة (مواتير، إنتركم، كهرباء)',
  cleaning: 'أدوات نظافة ولمبات ومستلزمات',
  subscription: 'اشتراكات وإيرادات الصندوق',
  deposit_return: 'عوائد / تسويات ودائع بنكية',
  emergency: 'مصروفات طوارئ',
  other: 'بنود أخرى واستثمار ودائع',
};

export const ReportsManager: React.FC<ReportsManagerProps> = ({ initialReport }) => {
  const {
    settings,
    apartments,
    deposits,
    waterLedger,
    generalLedger,
    selectedYear,
    selectedMonth,
    setSelectedYear,
    setSelectedMonth,
    getWaterAssessment,
    getRecordedWaterMonths,
    calculateMonthlyDue,
    getPaymentForApt,
    getApartmentMonthlyDepositYield,
    totalDepositsPrincipal,
    totalDepositsMonthlyYield,
    waterTotalIncome,
    waterTotalExpenses,
    waterFundBalance,
    generalTotalIncome,
    generalTotalExpenses,
    generalFundBalance,
    generalTotalDepositYieldsIncome,
    totalWaterShares,
  } = useBuilding();

  const [activeReport, setActiveReport] = useState<ReportType>(initialReport || 'monthly_summary');
  const [filterAptId, setFilterAptId] = useState<string>('all');
  const [onlyOverdue, setOnlyOverdue] = useState<boolean>(false);
  const [annualLedgerFilter, setAnnualLedgerFilter] = useState<'all' | 'income' | 'expense'>('all');

  React.useEffect(() => {
    if (initialReport) {
      setActiveReport(initialReport);
    }
  }, [initialReport]);

  const years = [2025, 2026, 2027, 2028, 2029];
  const months = Array.from({ length: 12 }, (_, i) => i + 1);

  // Current month's water assessment
  const currentWaterAssessment = getWaterAssessment(selectedYear, selectedMonth);

  // Calculations for current month's subscriptions
  let totalSubsDueThisMonth = 0;
  let totalSubsPaidThisMonth = 0;
  let paidApartmentsCount = 0;

  const apartmentsReportData = apartments.map((apt) => {
    // Subscription status for selected month
    const subPayment = getPaymentForApt(apt.id, selectedYear, selectedMonth);
    const subDue = calculateMonthlyDue(apt, selectedYear, selectedMonth);
    const subPaid = subPayment.paidAmount || (subPayment.isPaid ? subDue : 0);
    const subRemaining = Math.max(0, subDue - subPaid);

    totalSubsDueThisMonth += subDue;
    totalSubsPaidThisMonth += subPaid;
    if (subPayment.isPaid || subPaid >= subDue) paidApartmentsCount++;

    // Water assessment status for selected month
    const waterPay = currentWaterAssessment.payments[apt.id];
    const waterDue = waterPay ? waterPay.dueAmount : 0;
    const waterPaid = waterPay ? waterPay.paidAmount || (waterPay.isPaid ? waterDue : 0) : 0;
    const waterRemaining = Math.max(0, waterDue - waterPaid);

    // Deposit yields for this apartment
    const { totalMonthlyYield, breakdown } = getApartmentMonthlyDepositYield(apt.id);

    // Total net balance for this month
    const totalDue = subDue + waterDue;
    const totalPaid = subPaid + waterPaid;
    const totalRemaining = subRemaining + waterRemaining;

    return {
      apt,
      subDue,
      subPaid,
      subRemaining,
      subIsPaid: subPayment.isPaid || subPaid >= subDue,
      waterDue,
      waterPaid,
      waterRemaining,
      waterIsPaid: waterPay?.isPaid || false,
      monthlyDepositYield: totalMonthlyYield,
      depositBreakdown: breakdown,
      totalDue,
      totalPaid,
      totalRemaining,
      hasArrears: subRemaining > 0 || waterRemaining > 0,
    };
  });

  // Filtered apartments based on user controls
  const filteredApartments = apartmentsReportData.filter((item) => {
    if (filterAptId !== 'all' && item.apt.id !== filterAptId) return false;
    if (onlyOverdue && !item.hasArrears) return false;
    return true;
  });

  // General expenses for selected month
  const monthGeneralExpenses = generalLedger.filter((item) => {
    if (item.type !== 'expense') return false;
    try {
      const d = new Date(item.date);
      return d.getFullYear() === selectedYear && d.getMonth() + 1 === selectedMonth;
    } catch {
      return false;
    }
  });
  const totalMonthGeneralExpenses = monthGeneralExpenses.reduce((sum, item) => sum + item.amount, 0);

  // Deposit yields accrued in General Ledger for selected month
  const monthGeneralDepositYields = generalLedger
    .filter((item) => {
      if (item.type !== 'income' || item.category !== 'deposit_return') return false;
      const parts = (item.date || '').split('-');
      return (
        parseInt(parts[0], 10) === selectedYear && parseInt(parts[1], 10) === selectedMonth
      );
    })
    .reduce((sum, item) => sum + item.amount, 0);

  // Water expenses for selected month
  const monthWaterExpenses = waterLedger.filter(
    (item) => item.type === 'expense' && item.year === selectedYear && item.month === selectedMonth
  );
  const totalMonthWaterExpenses = monthWaterExpenses.reduce((sum, item) => sum + item.amount, 0);

  // Water collections for selected month
  const monthWaterIncome = waterLedger.filter(
    (item) => item.type === 'income' && item.year === selectedYear && item.month === selectedMonth
  );
  const totalMonthWaterIncome = monthWaterIncome.reduce((sum, item) => sum + item.amount, 0);

  // ----------------------------------------------------
  // Annual General Fund Report Computations (for selectedYear)
  // ----------------------------------------------------
  const isOpeningEntry = (item: typeof generalLedger[number]) =>
    item.id.startsWith('gl-open-') || item.title.includes('رصيد افتتاحي');

  const getItemYearMonth = (dateStr?: string) => {
    if (!dateStr) return { year: 0, month: 0 };
    const parts = dateStr.split('-');
    if (parts.length >= 2) {
      return {
        year: parseInt(parts[0], 10) || 0,
        month: parseInt(parts[1], 10) || 0,
      };
    }
    const d = new Date(dateStr);
    return {
      year: isNaN(d.getFullYear()) ? 0 : d.getFullYear(),
      month: isNaN(d.getMonth()) ? 0 : d.getMonth() + 1,
    };
  };

  // Prior years carry-over balance strictly before selectedYear
  const priorYearsNetBalance = generalLedger.reduce((sum, item) => {
    const { year } = getItemYearMonth(item.date);
    if (year > 0 && year < selectedYear) {
      return sum + (item.type === 'income' ? item.amount : -item.amount);
    }
    return sum;
  }, 0);

  const explicitOpeningForYear = generalLedger
    .filter((item) => {
      const { year } = getItemYearMonth(item.date);
      return year === selectedYear && isOpeningEntry(item);
    })
    .reduce((sum, item) => sum + (item.type === 'income' ? item.amount : -item.amount), 0);

  const annualOpeningBalance = +(priorYearsNetBalance + explicitOpeningForYear).toFixed(2);

  const yearNonOpeningEntries = generalLedger
    .filter((item) => {
      const { year } = getItemYearMonth(item.date);
      return year === selectedYear && !isOpeningEntry(item);
    })
    .sort((a, b) => a.date.localeCompare(b.date));

  const annualLedgerIncomeItems = yearNonOpeningEntries.filter((i) => i.type === 'income');
  const annualLedgerExpenseItems = yearNonOpeningEntries.filter((i) => i.type === 'expense');

  const totalAnnualGeneralIncome = +annualLedgerIncomeItems
    .reduce((sum, i) => sum + i.amount, 0)
    .toFixed(2);
  const totalAnnualGeneralExpenses = +annualLedgerExpenseItems
    .reduce((sum, i) => sum + i.amount, 0)
    .toFixed(2);
  const annualClosingBalance = +(
    annualOpeningBalance +
    totalAnnualGeneralIncome -
    totalAnnualGeneralExpenses
  ).toFixed(2);
  const annualNetOperatingFlow = +(totalAnnualGeneralIncome - totalAnnualGeneralExpenses).toFixed(2);

  // Annual subscriptions aggregated into ONE item per apartment for selectedYear (no monthly breakdown)
  let totalAnnualSubsDue = 0;
  let totalAnnualSubsPaid = 0;
  let totalAnnualSubsLedger = 0;

  const annualApartmentsSubsSummary = apartments.map((apt) => {
    let subsDue = 0;
    let subsPaid = 0;
    let paidMonthsCount = 0;

    for (let month = 1; month <= 12; month++) {
      const due = calculateMonthlyDue(apt, selectedYear, month);
      const pay = getPaymentForApt(apt.id, selectedYear, month);
      const paid = pay.paidAmount || (pay.isPaid ? due : 0);
      subsDue += due;
      subsPaid += paid;
      if (pay.isPaid || (due > 0 && paid >= due)) {
        paidMonthsCount += 1;
      }
    }

    const ledgerPaid = annualLedgerIncomeItems
      .filter((i) => i.category === 'subscription' && i.aptId === apt.id)
      .reduce((sum, i) => sum + i.amount, 0);

    const remaining = Math.max(0, +(subsDue - subsPaid).toFixed(2));

    totalAnnualSubsDue += subsDue;
    totalAnnualSubsPaid += subsPaid;
    totalAnnualSubsLedger += ledgerPaid;

    return {
      apt,
      paidMonthsCount,
      subsDue: +subsDue.toFixed(2),
      subsPaid: +subsPaid.toFixed(2),
      ledgerPaid: +ledgerPaid.toFixed(2),
      remaining,
    };
  });

  // Aggregated subscription income vs deposit yields vs other manual general ledger income
  const annualSubscriptionIncomeItems = annualLedgerIncomeItems.filter(
    (i) => i.category === 'subscription'
  );
  const annualDepositYieldIncomeItems = annualLedgerIncomeItems.filter(
    (i) => i.category === 'deposit_return'
  );
  const annualOtherIncomeItems = annualLedgerIncomeItems.filter(
    (i) => i.category !== 'subscription' && i.category !== 'deposit_return'
  );
  const totalAnnualSubscriptionIncomeInLedger = +annualSubscriptionIncomeItems
    .reduce((sum, i) => sum + i.amount, 0)
    .toFixed(2);
  const totalAnnualDepositYieldIncomeInLedger = +annualDepositYieldIncomeItems
    .reduce((sum, i) => sum + i.amount, 0)
    .toFixed(2);
  const totalAnnualOtherIncomeInLedger = +annualOtherIncomeItems
    .reduce((sum, i) => sum + i.amount, 0)
    .toFixed(2);

  // Group deposit yields into ONE aggregated line per deposit for selectedYear (no monthly breakdown)
  const annualDepositYieldsBreakdown = Object.values(
    annualDepositYieldIncomeItems.reduce<
      Record<
        string,
        {
          key: string;
          depositId?: string;
          depositName: string;
          principal: number;
          annualRate: number;
          payoutsCount: number;
          totalAmount: number;
        }
      >
    >((acc, item) => {
      const matchedDep =
        deposits.find((d) => d.id === item.depositId) ||
        deposits.find((d) => item.id.startsWith(`gl-dep-yield-${d.id}-`));
      const key = matchedDep ? `dep-${matchedDep.id}` : `manual-${item.title}`;
      if (!acc[key]) {
        acc[key] = {
          key,
          depositId: matchedDep?.id,
          depositName: matchedDep ? matchedDep.name : item.title,
          principal: matchedDep ? matchedDep.principal : 0,
          annualRate: matchedDep ? matchedDep.annualRate : 0,
          payoutsCount: 0,
          totalAmount: 0,
        };
      }
      acc[key].payoutsCount += 1;
      acc[key].totalAmount = +(acc[key].totalAmount + item.amount).toFixed(2);
      return acc;
    }, {})
  );

  // Expense Breakdown by Category for selectedYear
  const expenseCategoriesSummary = Object.entries(
    annualLedgerExpenseItems.reduce<Record<string, { count: number; total: number }>>((acc, item) => {
      const cat = item.category || 'other';
      if (!acc[cat]) acc[cat] = { count: 0, total: 0 };
      acc[cat].count += 1;
      acc[cat].total = +(acc[cat].total + item.amount).toFixed(2);
      return acc;
    }, {})
  )
    .map(([category, stats]) => ({
      category,
      label: GENERAL_CATEGORY_LABELS[category] || 'مصروفات عامة',
      count: stats.count,
      total: stats.total,
      percentage:
        totalAnnualGeneralExpenses > 0
          ? +((stats.total / totalAnnualGeneralExpenses) * 100).toFixed(1)
          : 0,
    }))
    .sort((a, b) => b.total - a.total);

  // Condensed General Fund Ledger (Aggregates subscription receipts and deposit yields; no monthly repetition)
  const condensedBaseEntries: {
    id: string;
    date: string;
    type: 'income' | 'expense';
    category: string;
    title: string;
    description?: string;
    amount: number;
  }[] = [];

  if (totalAnnualSubscriptionIncomeInLedger > 0) {
    condensedBaseEntries.push({
      id: `agg-subs-${selectedYear}`,
      date: `${selectedYear}-01-01`,
      type: 'income',
      category: 'subscription',
      title: `إجمالي اشتراكات الشقق المحصلة بالصندوق العام لعام ${selectedYear} (مجمعة)`,
      description: `مجمع ${apartments.length} شقة بدون تفصيل شهري (${annualSubscriptionIncomeItems.length} إيصال سداد)`,
      amount: totalAnnualSubscriptionIncomeInLedger,
    });
  }

  annualDepositYieldsBreakdown.forEach((depRow) => {
    condensedBaseEntries.push({
      id: `agg-dep-${depRow.key}-${selectedYear}`,
      date: `${selectedYear}-01-01`,
      type: 'income',
      category: 'deposit_return',
      title: `إجمالي عوائد ${depRow.depositName} لعام ${selectedYear} (مجمعة)`,
      description:
        depRow.principal > 0
          ? `أصل ${depRow.principal.toLocaleString('en-US')} ج بفائدة ${depRow.annualRate}% · مجمع ${depRow.payoutsCount} دفعة شهرية`
          : `مجمع ${depRow.payoutsCount} دفعة عائد وديعة بدون تفصيل شهري`,
      amount: depRow.totalAmount,
    });
  });

  [...annualOtherIncomeItems, ...annualLedgerExpenseItems]
    .sort((a, b) => a.date.localeCompare(b.date))
    .forEach((item) => {
      condensedBaseEntries.push({
        id: item.id,
        date: item.date,
        type: item.type,
        category: item.category,
        title: item.title,
        description: item.description,
        amount: item.amount,
      });
    });

  let ledgerCursorBalance = annualOpeningBalance;
  const annualChronologicalEntries = condensedBaseEntries.map((item) => {
    ledgerCursorBalance = +(
      ledgerCursorBalance + (item.type === 'income' ? item.amount : -item.amount)
    ).toFixed(2);
    return {
      ...item,
      computedBalanceAfter: ledgerCursorBalance,
    };
  });

  const filteredAnnualChronologicalEntries = annualChronologicalEntries.filter((item) => {
    if (annualLedgerFilter === 'all') return true;
    return item.type === annualLedgerFilter;
  });

  // ----------------------------------------------------
  // Separate Annual Water & Motors Report Computations (for selectedYear)
  // ----------------------------------------------------
  const waterMonthsInSelectedYear = getRecordedWaterMonths().filter(
    (m) => m.year === selectedYear
  );
  const waterAssessmentsInYear = waterMonthsInSelectedYear.map((m) =>
    getWaterAssessment(m.year, m.month)
  );

  const annualWaterBillsTotal = +waterAssessmentsInYear
    .reduce((sum, wa) => sum + (wa.billAmount || 0), 0)
    .toFixed(2);
  const annualWaterMaintTotal = +waterAssessmentsInYear
    .reduce((sum, wa) => sum + (wa.maintenanceAmount || 0), 0)
    .toFixed(2);

  const waterExpenseItemsInYear = waterLedger
    .filter((item) => {
      if (item.type !== 'expense') return false;
      const itemYear = item.year || getItemYearMonth(item.date).year;
      return itemYear === selectedYear;
    })
    .sort((a, b) => a.date.localeCompare(b.date));

  const waterLedgerExpensesTotalInYear = +waterExpenseItemsInYear
    .reduce((sum, i) => sum + i.amount, 0)
    .toFixed(2);
  const annualWaterExpensesTotal = Math.max(
    +(annualWaterBillsTotal + annualWaterMaintTotal).toFixed(2),
    waterLedgerExpensesTotalInYear
  );

  const waterLedgerIncomeInYear = +waterLedger
    .filter((item) => {
      if (item.type !== 'income') return false;
      const itemYear = item.year || getItemYearMonth(item.date).year;
      return itemYear === selectedYear;
    })
    .reduce((sum, i) => sum + i.amount, 0)
    .toFixed(2);

  let totalAnnualWaterDueAllApts = 0;
  let totalAnnualWaterPaidAllApts = 0;
  let totalAnnualWaterRemainingAllApts = 0;

  const annualWaterApartmentsSummary = apartments.map((apt) => {
    const share = apt.waterShare || 0;
    const isParticipating = share > 0;
    let dueYear = 0;
    let paidYear = 0;

    waterAssessmentsInYear.forEach((wa) => {
      const due = isParticipating ? +((wa.costPerShare || 0) * share).toFixed(2) : 0;
      const pay = wa.payments ? wa.payments[apt.id] : undefined;
      let paid = pay ? pay.paidAmount || (pay.isPaid ? due : 0) : 0;

      const ledgerMatches = waterLedger.filter(
        (l) =>
          l.type === 'income' &&
          l.aptId === apt.id &&
          l.year === wa.year &&
          l.month === wa.month
      );
      if (ledgerMatches.length > 0) {
        const ledgerSum = ledgerMatches.reduce((s, l) => s + l.amount, 0);
        if (ledgerSum > paid) paid = ledgerSum;
      }

      dueYear += due;
      paidYear += paid;
    });

    const advanceWaterCredits = waterLedger
      .filter(
        (l) =>
          l.type === 'income' &&
          l.aptId === apt.id &&
          (l.year === selectedYear || getItemYearMonth(l.date).year === selectedYear) &&
          !waterAssessmentsInYear.some((wa) => wa.month === l.month && wa.year === l.year)
      )
      .reduce((s, l) => s + l.amount, 0);
    paidYear += advanceWaterCredits;

    const dueRounded = +dueYear.toFixed(2);
    const paidRounded = +paidYear.toFixed(2);
    const remaining = Math.max(0, +(dueRounded - paidRounded).toFixed(2));

    totalAnnualWaterDueAllApts += dueRounded;
    totalAnnualWaterPaidAllApts += paidRounded;
    totalAnnualWaterRemainingAllApts += remaining;

    return {
      apt,
      share,
      isParticipating,
      dueYear: dueRounded,
      paidYear: paidRounded,
      remaining,
      isSettled: isParticipating ? remaining <= 0.01 : true,
    };
  });

  const annualWaterCollectedTotal = Math.max(
    waterLedgerIncomeInYear,
    +totalAnnualWaterPaidAllApts.toFixed(2)
  );
  const annualWaterNetBalance = +(
    annualWaterCollectedTotal - annualWaterExpensesTotal
  ).toFixed(2);

  // Official 2026 Expenses Ledger computations (live from generalLedger, opening = 11199)
  const officialOpeningEntry2026 = generalLedger.find(
    (item) =>
      item.id === 'gl-open-2026' ||
      (getItemYearMonth(item.date).year === 2026 && isOpeningEntry(item))
  );
  const officialOpeningBalance2026 = officialOpeningEntry2026
    ? officialOpeningEntry2026.amount
    : 11199;
  const officialIncomeTotal2026 = +generalLedger
    .filter(
      (item) =>
        item.type === 'income' &&
        !isOpeningEntry(item) &&
        getItemYearMonth(item.date).year === 2026
    )
    .reduce((sum, i) => sum + i.amount, 0)
    .toFixed(2);
  const officialExpensesList2026 = generalLedger.filter(
    (item) => item.type === 'expense' && getItemYearMonth(item.date).year === 2026
  );
  const officialExpensesTotal2026 = +officialExpensesList2026
    .reduce((sum, i) => sum + i.amount, 0)
    .toFixed(2);
  const officialNetBalance2026 = +(
    officialOpeningBalance2026 +
    officialIncomeTotal2026 -
    officialExpensesTotal2026
  ).toFixed(2);

  // Running balance map for 2026 official expenses rows
  const official2026BalanceById = React.useMemo(() => {
    const map = new Map<string, number>();
    const entries2026 = generalLedger
      .map((item, idx) => ({ item, idx }))
      .filter(({ item }) => getItemYearMonth(item.date).year === 2026)
      .sort((a, b) => {
        const aOpen = isOpeningEntry(a.item);
        const bOpen = isOpeningEntry(b.item);
        if (aOpen && !bOpen) return -1;
        if (!aOpen && bOpen) return 1;
        const cmp = a.item.date.localeCompare(b.item.date);
        if (cmp !== 0) return cmp;
        if (a.item.id.startsWith('gl-exp-') && b.item.id.startsWith('gl-exp-')) {
          return a.idx - b.idx;
        }
        return b.idx - a.idx;
      });
    let cursor = 0;
    entries2026.forEach(({ item }) => {
      cursor = +(cursor + (item.type === 'income' ? item.amount : -item.amount)).toFixed(2);
      map.set(item.id, cursor);
    });
    return map;
  }, [generalLedger]);

  // ----------------------------------------------------
  // CSV Export Handlers for each Report Type
  // ----------------------------------------------------
  const handleExportCSV = () => {
    const todayStr = new Date().toISOString().split('T')[0];

    if (activeReport === 'monthly_summary') {
      const rows: (string | number)[][] = [
        ['التقرير المالي الشهري الشامل - عمارة أولاد الملك'],
        ['العنوان', settings.address],
        ['الفترة', `${getArabicMonthName(selectedMonth)} ${selectedYear}`],
        ['تاريخ التقرير', todayStr],
        [],
        ['1. ملخص اشتراكات الصندوق العام'],
        ['إجمالي المطلوب تحصيله (ج)', totalSubsDueThisMonth],
        ['إجمالي المحصل فعلياً (ج)', totalSubsPaidThisMonth],
        ['إجمالي المتأخرات المتبقية (ج)', Math.max(0, totalSubsDueThisMonth - totalSubsPaidThisMonth)],
        ['عدد الشقق المسددة', `${paidApartmentsCount} من 21`],
        [],
        ['2. ملخص حساب المياه والمواتير'],
        ['فاتورة المياه الشهرية (ج)', currentWaterAssessment.billAmount],
        ['مصروفات صيانة المواتير (ج)', currentWaterAssessment.maintenanceAmount],
        ['إجمالي المطلوب تقسيمه (ج)', currentWaterAssessment.totalAmount],
        ['تكلفة الحصة الكاملة 1.0 (ج)', currentWaterAssessment.costPerShare],
        ['تكلفة نصف الحصة 0.5 لشقة مدحت عجيب (ج)', +(currentWaterAssessment.costPerShare * 0.5).toFixed(2)],
        ['إجمالي المحصل من مياه الشهر (ج)', totalMonthWaterIncome],
        [],
        ['3. عوائد الودائع البنكية للشهر'],
        ['إجمالي أصل الودائع بالبنك الأهلي (ج)', totalDepositsPrincipal],
        ['إجمالي العائد الشهري الموزع (ج)', totalDepositsMonthlyYield],
        [],
        ['4. تفاصيل الشقق للشهر'],
        ['رقم الشقة', 'الساكن', 'الدور', 'اشتراك الصندوق', 'المسدد اشتراك', 'المتبقي اشتراك', 'حصة المياه', 'المسدد مياه', 'عائد الوديعة الشهري', 'صافي المطلوب'],
      ];

      apartmentsReportData.forEach((row) => {
        rows.push([
          row.apt.unitNumber,
          row.apt.residentName,
          row.apt.floorName,
          row.subDue,
          row.subPaid,
          row.subRemaining,
          row.waterDue,
          row.waterPaid,
          row.monthlyDepositYield.toFixed(2),
          row.totalRemaining,
        ]);
      });

      downloadCSV(`تقرير_مالي_شهري_${selectedYear}_${selectedMonth}`, rows);
    } else if (activeReport === 'apartments_arrears') {
      const rows: (string | number)[][] = [
        ['كشف حساب ومستحقات الشقق والمتأخرات - عمارة أولاد الملك'],
        ['الفترة', `${getArabicMonthName(selectedMonth)} ${selectedYear}`],
        ['تاريخ التقرير', todayStr],
        [],
        ['رقم الشقة', 'اسم الساكن', 'الدور', 'حالة الاشتراك', 'مطلوب اشتراك', 'مسدد اشتراك', 'متأخر اشتراك', 'حصة المياه', 'مطلوب مياه', 'مسدد مياه', 'متأخر مياه', 'عائد الوديعة المستحق', 'إجمالي المتأخرات'],
      ];

      filteredApartments.forEach((r) => {
        rows.push([
          r.apt.unitNumber,
          r.apt.residentName,
          r.apt.floorName,
          r.apt.isFixedSubscription ? 'اشتراك ثابت 200 ج' : 'اشتراك عام',
          r.subDue,
          r.subPaid,
          r.subRemaining,
          r.apt.waterShare === 1 ? 'كاملة (1.0)' : r.apt.waterShare === 0.5 ? 'نصف (0.5)' : 'غير مشترك',
          r.waterDue,
          r.waterPaid,
          r.waterRemaining,
          r.monthlyDepositYield.toFixed(2),
          r.totalRemaining,
        ]);
      });

      downloadCSV(`كشف_حساب_الشقق_والمتأخرات_${selectedYear}_${selectedMonth}`, rows);
    } else if (activeReport === 'deposits_yields') {
      const rows: (string | number)[][] = [
        ['بيان محفظة الودائع والشهادات البنكية وعوائدها - البنك الأهلي المصري'],
        ['عمارة أولاد الملك - 9 ش القضاعي، شبرا مصر'],
        ['تاريخ التقرير', todayStr],
        [],
        ['اسم الوديعة / الشهادة', 'المبلغ الأصلي (ج)', 'سعر الفائدة', 'الفائدة متغيرة/ثابتة', 'تاريخ الإصدار', 'تاريخ الاستحقاق', 'العائد الشهري (ج)', 'العائد السنوي (ج)', 'نطاق المشاركة', 'حالة الاستحقاق'],
      ];

      deposits.forEach((dep) => {
        const monthly = (dep.principal * (dep.annualRate / 100)) / 12;
        const annual = dep.principal * (dep.annualRate / 100);
        const status = checkDepositMaturity(dep.maturityDate);
        rows.push([
          dep.name,
          dep.principal,
          `${dep.annualRate}%`,
          dep.isVariableRate ? 'متغيرة' : 'ثابتة',
          dep.issueDate,
          dep.maturityDate,
          monthly.toFixed(2),
          annual.toFixed(2),
          dep.participantScope === 'all'
            ? 'جميع الـ 21 شقة'
            : dep.participantScope === 'specific_resident'
            ? 'خاصة بأ/ مينا نظمي (شقة 603)'
            : 'الـ 17 شقة المشتركة',
          status.statusText,
        ]);
      });

      rows.push([]);
      rows.push(['توزيع العائد الشهري لكل شقة:']);
      rows.push(['رقم الشقة', 'اسم الساكن', 'العائد الشهري المستحق (ج)', 'العائد السنوي المستحق (ج)']);

      apartments.forEach((apt) => {
        const { totalMonthlyYield } = getApartmentMonthlyDepositYield(apt.id);
        rows.push([
          apt.unitNumber,
          apt.residentName,
          totalMonthlyYield.toFixed(2),
          (totalMonthlyYield * 12).toFixed(2),
        ]);
      });

      downloadCSV(`محفظة_الودائع_والعوائد_${todayStr}`, rows);
    } else if (activeReport === 'water_fund') {
      const rows: (string | number)[][] = [
        ['تقرير كشف حساب صندوق المياه والمواتير'],
        ['عمارة أولاد الملك - 9 ش القضاعي'],
        ['تاريخ التقرير', todayStr],
        ['إجمالي الوارد (ج)', waterTotalIncome],
        ['إجمالي المنصرف (ج)', waterTotalExpenses],
        ['الرصيد الصافي المتاح (ج)', waterFundBalance],
        [],
        ['حركات الصندوق التاريخية (وارد ومنصرف):'],
        ['التاريخ', 'النوع', 'البند والتفاصيل', 'الشهر المعني', 'رقم الإيصال / الفاتورة', 'المبلغ (ج)'],
      ];

      waterLedger.forEach((item) => {
        rows.push([
          item.date,
          item.type === 'income' ? 'وارد اشتراك' : 'منصرف صيانة/فاتورة',
          item.title,
          item.month ? `${item.month}/${item.year}` : '-',
          item.receiptNumber || '-',
          item.type === 'income' ? item.amount : -item.amount,
        ]);
      });

      downloadCSV(`تقرير_صندوق_المياه_والمواتير_${todayStr}`, rows);
    } else if (activeReport === 'official_expenses_2026') {
      const rows: (string | number)[][] = [
        ['جدول المنصرفات المعتمد لعام 2026 حتى اليوم - طبقاً لدفتر العمارة المرفق'],
        ['عمارة أولاد الملك - 9 ش القضاعي، الساحل، شبرا مصر'],
        ['تاريخ التقرير', todayStr],
        ['الرصيد الافتتاحي المحول من العام السابق (ج)', officialOpeningBalance2026],
        ['إجمالي الوارد المسجل خلال 2026 (ج)', officialIncomeTotal2026],
        ['إجمالي المنصرفات الرسمية (ج)', officialExpensesTotal2026],
        ['الرصيد النهائي المتبقي (ج)', officialNetBalance2026],
        [],
        ['م', 'التاريخ', 'بيان المنصرف', 'المبلغ (ج)', 'الرصيد بعد الحركة (ج)'],
      ];

      officialExpensesList2026.forEach((item, index) => {
        const bal = official2026BalanceById.get(item.id);
        rows.push([
          index + 1,
          item.date,
          item.title,
          item.amount,
          bal !== undefined ? bal : '-',
        ]);
      });

      downloadCSV(`جدول_المنصرفات_المعتمد_2026`, rows);
    } else if (activeReport === 'annual_general_fund') {
      const rows: (string | number)[][] = [
        [`التقرير السنوي للصندوق العام لعام ${selectedYear} (مفصول عن المياه والمواتير) - عمارة أولاد الملك`],
        ['العنوان', settings.address],
        ['تاريخ التقرير', todayStr],
        [],
        ['1. الملخص التنفيذي للصندوق العام'],
        ['الرصيد الافتتاحي المحول من العام السابق (ج)', annualOpeningBalance],
        ['إجمالي وارد الاشتراكات المجمعة بالخزينة (ج)', totalAnnualSubscriptionIncomeInLedger],
        ['إجمالي عوائد الودائع البنكية الواردة للصندوق العام (ج)', totalAnnualDepositYieldIncomeInLedger],
        ['إيرادات أخرى بالصندوق العام (ج)', totalAnnualOtherIncomeInLedger],
        ['إجمالي الوارد العام للعام (ج)', totalAnnualGeneralIncome],
        ['إجمالي المنصرف من الصندوق العام (ج)', totalAnnualGeneralExpenses],
        ['صافي فائض / عجز التشغيل السنوي (ج)', annualNetOperatingFlow],
        ['الرصيد الختامي المتاح بنهاية العام (ج)', annualClosingBalance],
        [],
        ['2. كشف اشتراكات الشقق السنوي (بند واحد مجمع لكل شقة بدون تفصيل شهري)'],
        ['م', 'رقم الشقة', 'اسم الساكن', 'نظام الاشتراك', 'الشهور المسددة', 'الاشتراك السنوي المقرر (ج)', 'إجمالي المسدد للعام (ج)', 'المتبقي عن العام (ج)'],
      ];

      annualApartmentsSubsSummary.forEach((row, idx) => {
        rows.push([
          idx + 1,
          row.apt.unitNumber,
          row.apt.residentName,
          row.apt.isFixedSubscription ? 'ثابت (200 ج/شهر)' : 'عادي (150 ج/شهر)',
          `${row.paidMonthsCount} من 12`,
          row.subsDue,
          row.subsPaid,
          row.remaining,
        ]);
      });

      rows.push([]);
      rows.push(['3. عوائد الودائع البنكية الواردة للصندوق العام (مجمعة لكل وديعة بدون تفصيل شهري)']);
      rows.push(['الشهادة / الوديعة', 'أصل الوديعة (ج)', 'نسبة الفائدة', 'عدد الدفعات', 'إجمالي العائد الوارد للعام (ج)']);
      annualDepositYieldsBreakdown.forEach((depRow) => {
        rows.push([
          depRow.depositName,
          depRow.principal,
          `${depRow.annualRate}%`,
          depRow.payoutsCount,
          depRow.totalAmount,
        ]);
      });

      rows.push([]);
      rows.push(['4. تحليل المصروفات السنوية للصندوق العام حسب التصنيف']);
      rows.push(['التصنيف', 'عدد الحركات', 'إجمالي المبلغ (ج)', 'النسبة من المنصرف (%)']);

      expenseCategoriesSummary.forEach((cat) => {
        rows.push([cat.label, cat.count, cat.total, `${cat.percentage}%`]);
      });

      rows.push([]);
      rows.push([`4. بيان حركات الصندوق العام السنوي لعام ${selectedYear} (الاشتراكات مجمعة)`]);
      rows.push(['م', 'التاريخ', 'النوع', 'التصنيف', 'البيان', 'المبلغ (ج)', 'الرصيد التراكمي (ج)']);

      annualChronologicalEntries.forEach((item, index) => {
        rows.push([
          index + 1,
          item.date,
          item.type === 'income' ? 'وارد' : 'منصرف',
          GENERAL_CATEGORY_LABELS[item.category] || 'مصروفات عامة',
          item.title,
          item.type === 'income' ? item.amount : -item.amount,
          item.computedBalanceAfter,
        ]);
      });

      downloadCSV(`التقرير_السنوي_للصندوق_العام_${selectedYear}_${todayStr}`, rows);
    } else if (activeReport === 'annual_water_fund') {
      const rows: (string | number)[][] = [
        [`التقرير السنوي لصندوق المياه والمواتير لعام ${selectedYear} (مستقل عن الصندوق العام) - عمارة أولاد الملك`],
        ['العنوان', settings.address],
        ['تاريخ التقرير', todayStr],
        [],
        ['1. الملخص السنوي لصندوق المياه والمواتير'],
        ['إجمالي فواتير المياه للعام (ج)', annualWaterBillsTotal],
        ['إجمالي صيانة المواتير والمستلزمات للعام (ج)', annualWaterMaintTotal],
        ['إجمالي مصروفات المياه والمواتير للعام (ج)', annualWaterExpensesTotal],
        ['إجمالي المحصل من الشقق للعام (ج)', annualWaterCollectedTotal],
        ['إجمالي المتبقي على الشقق للعام (ج)', +totalAnnualWaterRemainingAllApts.toFixed(2)],
        ['صافي موقف صندوق المياه للعام (ج)', annualWaterNetBalance],
        [],
        ['2. كشف حساب الشقق السنوي للمياه والمواتير (بند واحد مجمع لكل شقة بدون تفصيل شهري)'],
        ['م', 'رقم الشقة', 'اسم الساكن', 'الحصة', 'المستحق للعام (ج)', 'المسدد للعام (ج)', 'المتبقي (ج)', 'الحالة'],
      ];

      annualWaterApartmentsSummary.forEach((row, idx) => {
        rows.push([
          idx + 1,
          row.apt.unitNumber,
          row.apt.residentName,
          row.isParticipating ? row.share : 'معفى (0)',
          row.dueYear,
          row.paidYear,
          row.remaining,
          !row.isParticipating ? 'غير مشترك' : row.isSettled ? 'خالص السداد' : 'مطلوب سداد',
        ]);
      });

      rows.push([]);
      rows.push([`3. بيان فواتير المياه ومصروفات صيانة المواتير لعام ${selectedYear}`]);
      rows.push(['م', 'التاريخ', 'البند', 'المبلغ (ج)']);
      waterExpenseItemsInYear.forEach((item, idx) => {
        rows.push([idx + 1, item.date, item.title, item.amount]);
      });

      downloadCSV(`التقرير_السنوي_للمياه_والمواتير_${selectedYear}_${todayStr}`, rows);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner and Navigation Bar */}
      <div className="no-print bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <div className="w-10 h-10 rounded-xl bg-cyan-600/10 border border-cyan-600/20 text-cyan-700 dark:text-cyan-400 flex items-center justify-center font-bold">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  مركز التقارير المالية والطباعة المعتمدة
                </h2>
                <p className="text-xs text-slate-500">
                  إصدار وتوليد التقارير المالية الدورية، كشوفات الحساب، ومطابقات الودائع والمياه لطباعتها أو تصديرها لإكسيل
                </p>
              </div>
            </div>
          </div>

          {/* Action Buttons: Print & Excel Export */}
          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              onClick={() => window.print()}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 rounded-xl text-xs font-bold flex items-center gap-2 shadow-xs transition-colors cursor-pointer"
              title="طباعة التقرير بصيغة A4 رسمية أو حفظه كـ PDF"
            >
              <Printer className="w-4 h-4" />
              <span>طباعة التقرير / PDF</span>
            </button>

            <button
              onClick={handleExportCSV}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-xs transition-colors cursor-pointer"
              title="تنزيل التقرير بملف إكسيل Excel عربي منسق"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>تصدير إلى Excel (CSV)</span>
            </button>
          </div>
        </div>

        {/* Report Selector Tabs */}
        <div className="flex items-center overflow-x-auto gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 scrollbar-none">
          <button
            onClick={() => setActiveReport('monthly_summary')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
              activeReport === 'monthly_summary'
                ? 'bg-cyan-700 text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
            }`}
          >
            <Calendar className="w-4 h-4" />
            <span>التقرير المالي الشهري الشامل</span>
          </button>

          <button
            onClick={() => setActiveReport('annual_general_fund')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
              activeReport === 'annual_general_fund'
                ? 'bg-cyan-700 text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
            }`}
          >
            <Wallet className="w-4 h-4" />
            <span>التقرير السنوي للصندوق العام</span>
          </button>

          <button
            onClick={() => setActiveReport('annual_water_fund')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
              activeReport === 'annual_water_fund'
                ? 'bg-cyan-700 text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
            }`}
          >
            <Droplet className="w-4 h-4" />
            <span>التقرير السنوي للمياه والمواتير</span>
          </button>

          <button
            onClick={() => setActiveReport('apartments_arrears')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
              activeReport === 'apartments_arrears'
                ? 'bg-cyan-700 text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>كشف حساب الشقق والمتأخرات</span>
          </button>

          <button
            onClick={() => setActiveReport('deposits_yields')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
              activeReport === 'deposits_yields'
                ? 'bg-cyan-700 text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
            }`}
          >
            <Banknote className="w-4 h-4" />
            <span>تقرير الودائع البنكية وعوائدها</span>
          </button>

          <button
            onClick={() => setActiveReport('water_fund')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
              activeReport === 'water_fund'
                ? 'bg-cyan-700 text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
            }`}
          >
            <Droplet className="w-4 h-4" />
            <span>سجل حركات المياه والمواتير</span>
          </button>

          <button
            onClick={() => setActiveReport('official_expenses_2026')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
              activeReport === 'official_expenses_2026'
                ? 'bg-cyan-700 text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
            }`}
          >
            <DollarSign className="w-4 h-4" />
            <span>تقرير المنصرفات الرسمية 2026</span>
          </button>
        </div>

        {/* Filter Controls (Shown for monthly, annual general/water fund & arrears reports) */}
        {(activeReport === 'monthly_summary' ||
          activeReport === 'annual_general_fund' ||
          activeReport === 'annual_water_fund' ||
          activeReport === 'apartments_arrears') && (
          <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-cyan-600" />
                {activeReport === 'annual_general_fund' || activeReport === 'annual_water_fund'
                  ? 'سنة التقرير:'
                  : 'شهر التقرير:'}
              </span>
              {activeReport !== 'annual_general_fund' && activeReport !== 'annual_water_fund' && (
                <select
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(Number(e.target.value))}
                  className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg font-medium"
                >
                  {months.map((m) => (
                    <option key={m} value={m}>
                      {getArabicMonthName(m)}
                    </option>
                  ))}
                </select>
              )}
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg font-medium"
              >
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            {activeReport === 'annual_general_fund' && (
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
                <button
                  onClick={() => setAnnualLedgerFilter('all')}
                  className={`px-3 py-1 rounded-md font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    annualLedgerFilter === 'all'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  جميع الحركات ({annualChronologicalEntries.length})
                </button>
                <button
                  onClick={() => setAnnualLedgerFilter('income')}
                  className={`px-3 py-1 rounded-md font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    annualLedgerFilter === 'income'
                      ? 'bg-white dark:bg-slate-900 text-emerald-700 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  الوارد فقط ({annualChronologicalEntries.filter((i) => i.type === 'income').length})
                </button>
                <button
                  onClick={() => setAnnualLedgerFilter('expense')}
                  className={`px-3 py-1 rounded-md font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    annualLedgerFilter === 'expense'
                      ? 'bg-white dark:bg-slate-900 text-rose-700 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  المنصرف فقط ({annualLedgerExpenseItems.length})
                </button>
              </div>
            )}

            {activeReport === 'apartments_arrears' && (
              <>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                    <Filter className="w-3.5 h-3.5 text-cyan-600" />
                    تصفية الشقق:
                  </span>
                  <select
                    value={filterAptId}
                    onChange={(e) => setFilterAptId(e.target.value)}
                    className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg font-medium"
                  >
                    <option value="all">جميع الشقق (21 شقة)</option>
                    {apartments.map((apt) => (
                      <option key={apt.id} value={apt.id}>
                        شقة {apt.unitNumber} - {apt.residentName}
                      </option>
                    ))}
                  </select>
                </div>

                <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-700 dark:text-slate-300 bg-amber-50 dark:bg-amber-950/40 px-3 py-1.5 rounded-lg border border-amber-200 dark:border-amber-800">
                  <input
                    type="checkbox"
                    checked={onlyOverdue}
                    onChange={(e) => setOnlyOverdue(e.target.checked)}
                    className="w-3.5 h-3.5 rounded text-amber-600 focus:ring-amber-500"
                  />
                  <span>عرض الشقق التي عليها متأخرات فقط</span>
                </label>
              </>
            )}
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* Printable Report Document (Styled for screen and flawless A4 printing)   */}
      {/* ========================================================================= */}
      <div className="bg-white text-slate-900 border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm print:border-none print:shadow-none print:p-0 space-y-6">
        {/* Official Header */}
        <div className="border-b-2 border-slate-800 pb-5">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <span className="text-[11px] font-bold text-slate-500 block">
                جمهورية مصر العربية · محافظة القاهرة · حي الساحل · شبرا مصر
              </span>
              <h1 className="text-xl sm:text-2xl font-black text-slate-950 tracking-tight">
                عمارة أولاد الملك - 9 شارع القضاعي
              </h1>
              <p className="text-xs text-slate-600">
                منظومة الإدارة المالية لاتحاد الشاغلين (7 طوابق متكررة · 21 وحدة سكنية)
              </p>
            </div>

            <div className="text-left text-xs font-mono space-y-1 border-r pr-4 border-slate-200">
              <div>
                <span className="text-slate-400">التاريخ: </span>
                <span className="font-bold">{new Date().toISOString().split('T')[0]}</span>
              </div>
              <div>
                <span className="text-slate-400">الفترة: </span>
                <span className="font-bold">
                  {activeReport === 'annual_general_fund' || activeReport === 'annual_water_fund'
                    ? `السنة المالية ${selectedYear}`
                    : `${getArabicMonthName(selectedMonth)} ${selectedYear}`}
                </span>
              </div>
              <div>
                <span className="text-slate-400">مسؤول الصندوق: </span>
                <span className="font-bold">{settings.treasurerName || 'إدارة العمارة'}</span>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              {activeReport === 'monthly_summary' &&
                `التقرير المالي الشهري الشامل - شهر ${getArabicMonthName(selectedMonth)} ${selectedYear}`}
              {activeReport === 'annual_general_fund' &&
                `التقرير السنوي للصندوق العام (مفصول عن المياه والمواتير) - السنة المالية ${selectedYear}`}
              {activeReport === 'annual_water_fund' &&
                `التقرير السنوي لصندوق المياه والمواتير (مستقل عن الصندوق العام) - السنة المالية ${selectedYear}`}
              {activeReport === 'apartments_arrears' &&
                `كشف حساب ومستحقات الشقق وحالة التحصيل - ${getArabicMonthName(selectedMonth)} ${selectedYear}`}
              {activeReport === 'deposits_yields' &&
                'بيان محفظة الودائع والشهادات البنكية وعوائدها بالبنك الأهلي المصري'}
              {activeReport === 'water_fund' &&
                'تقرير كشف حساب صندوق المياه وصيانة المواتير المشترك'}
              {activeReport === 'official_expenses_2026' &&
                'جدول المنصرفات الرسمية المعتمد لعام 2026 (طبقاً لدفتر العمارة المرفق)'}
            </h2>
            <span className="text-xs text-slate-500 font-mono">
              تقرير رسمي معتمد
            </span>
          </div>
        </div>

        {/* ================================================================= */}
        {/* REPORT 1: Monthly Financial Summary                              */}
        {/* ================================================================= */}
        {activeReport === 'monthly_summary' && (
          <div className="space-y-6">
            {/* KPI Summary Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="text-xs text-slate-500 block">اشتراكات الصندوق المطلوب:</span>
                <div className="text-lg font-black font-mono tabular-nums text-slate-900 mt-1">
                  {formatCurrency(totalSubsDueThisMonth)}
                </div>
                <span className="text-[10px] text-slate-400 block mt-0.5">
                  محصل: {formatCurrency(totalSubsPaidThisMonth)}
                </span>
              </div>

              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="text-xs text-slate-500 block">فاتورة وصيانة المياه:</span>
                <div className="text-lg font-black font-mono tabular-nums text-cyan-800 mt-1">
                  {formatCurrency(currentWaterAssessment.totalAmount)}
                </div>
                <span className="text-[10px] text-cyan-700 block mt-0.5">
                  الحصة: {currentWaterAssessment.costPerShare.toFixed(2)} ج (12.5 حصة)
                </span>
              </div>

              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="text-xs text-slate-500 block">عوائد الودائع البنكية (للشهر):</span>
                <div className="text-lg font-black font-mono tabular-nums text-emerald-700 mt-1">
                  {formatCurrency(monthGeneralDepositYields > 0 ? monthGeneralDepositYields : totalDepositsMonthlyYield)}
                </div>
                <span className="text-[10px] text-emerald-600 block mt-0.5">
                  مرحل للصندوق: {formatCurrency(monthGeneralDepositYields)} · مصروف الشهر: {formatCurrency(totalMonthGeneralExpenses)}
                </span>
              </div>

              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="text-xs text-slate-500 block">نسبة تحصيل الاشتراكات:</span>
                <div className="text-lg font-black font-mono tabular-nums text-indigo-700 mt-1">
                  {((paidApartmentsCount / apartments.length) * 100).toFixed(0)}%
                </div>
                <span className="text-[10px] text-indigo-600 block mt-0.5">
                  سدد {paidApartmentsCount} من أصل 21 شقة
                </span>
              </div>
            </div>

            {/* Section 1: Water & Motors Breakdown for the Month */}
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="bg-slate-100 px-4 py-2.5 font-bold text-xs text-slate-800 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Droplet className="w-3.5 h-3.5 text-cyan-700" />
                  بيان تقسيم مياه الشرب وصيانة المواتير لشهر {getArabicMonthName(selectedMonth)} {selectedYear}
                </span>
                <span className="font-mono text-cyan-900 font-bold">
                  إجمالي المبلغ المطلوب تقسيمه: {formatCurrency(currentWaterAssessment.totalAmount)}
                </span>
              </div>
              <div className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div>
                  <span className="text-slate-500 block">فاتورة شركة المياه:</span>
                  <span className="text-sm font-bold font-mono text-slate-900">
                    {formatCurrency(currentWaterAssessment.billAmount)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">مصروفات صيانة المواتير:</span>
                  <span className="text-sm font-bold font-mono text-slate-900">
                    {formatCurrency(currentWaterAssessment.maintenanceAmount)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">نصيب الحصة الكاملة (1.0) / نصف الحصة (0.5):</span>
                  <span className="text-sm font-bold font-mono text-cyan-800">
                    {currentWaterAssessment.costPerShare.toFixed(2)} ج.م / {(currentWaterAssessment.costPerShare * 0.5).toFixed(2)} ج.م
                  </span>
                </div>
              </div>
            </div>

            {/* Section 2: Apartments Collection Matrix for the Month */}
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="bg-slate-100 px-4 py-2.5 font-bold text-xs text-slate-800 flex items-center justify-between">
                <span>كشف تحصيل الاشتراكات والمياه حسب الشقق (21 شقة)</span>
                <span className="text-[11px] text-slate-500">
                  المحصل: {formatCurrency(totalSubsPaidThisMonth)} · المتبقي:{' '}
                  {formatCurrency(Math.max(0, totalSubsDueThisMonth - totalSubsPaidThisMonth))}
                </span>
              </div>
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-3">الشقة</th>
                    <th className="py-2 px-3">الساكن</th>
                    <th className="py-2 px-3">الدور</th>
                    <th className="py-2 px-3">اشتراك العمارة</th>
                    <th className="py-2 px-3">حالة السداد</th>
                    <th className="py-2 px-3">حصة المياه</th>
                    <th className="py-2 px-3">سداد المياه</th>
                    <th className="py-2 px-3">عائد الوديعة</th>
                    <th className="py-2 px-3 text-left">المتبقي</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {apartmentsReportData.map((row) => (
                    <tr key={row.apt.id} className="hover:bg-slate-50">
                      <td className="py-2 px-3 font-mono font-bold text-slate-900">
                        {row.apt.unitNumber}
                      </td>
                      <td className="py-2 px-3 font-medium text-slate-900">
                        {row.apt.residentName}
                      </td>
                      <td className="py-2 px-3 text-slate-500">{row.apt.floorName}</td>
                      <td className="py-2 px-3 font-mono">
                        {row.subDue} ج
                        {row.apt.isFixedSubscription && (
                          <span className="text-[10px] text-slate-400 mr-1">(ثابت)</span>
                        )}
                      </td>
                      <td className="py-2 px-3">
                        {row.subIsPaid ? (
                          <span className="text-emerald-700 font-bold flex items-center gap-1">
                            <Check className="w-3 h-3 text-emerald-600" />
                            مسدد
                          </span>
                        ) : (
                          <span className="text-rose-700 font-bold">غير مسدد</span>
                        )}
                      </td>
                      <td className="py-2 px-3 font-mono">
                        {row.waterDue > 0 ? `${row.waterDue} ج` : '-'}
                      </td>
                      <td className="py-2 px-3">
                        {row.waterDue > 0 ? (
                          row.waterIsPaid ? (
                            <span className="text-emerald-700 font-bold">مسدد</span>
                          ) : (
                            <span className="text-rose-600 font-bold">غير مسدد</span>
                          )
                        ) : (
                          <span className="text-slate-400">معفى</span>
                        )}
                      </td>
                      <td className="py-2 px-3 font-mono text-emerald-700 font-bold">
                        +{row.monthlyDepositYield.toFixed(2)} ج
                      </td>
                      <td className="py-2 px-3 font-mono font-bold text-left">
                        {row.totalRemaining > 0 ? (
                          <span className="text-rose-600">{row.totalRemaining} ج</span>
                        ) : (
                          <span className="text-emerald-600">0.00 ج</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-slate-100 font-bold text-slate-900 border-t-2 border-slate-300">
                  <tr>
                    <td colSpan={3} className="py-2 px-3">
                      الإجمالي العام:
                    </td>
                    <td className="py-2 px-3 font-mono">{totalSubsDueThisMonth} ج</td>
                    <td className="py-2 px-3 text-emerald-700 font-mono">
                      محصل: {totalSubsPaidThisMonth} ج
                    </td>
                    <td className="py-2 px-3 font-mono">
                      {currentWaterAssessment.totalAmount} ج
                    </td>
                    <td className="py-2 px-3 text-cyan-800 font-mono">
                      {totalMonthWaterIncome} ج
                    </td>
                    <td className="py-2 px-3 font-mono text-emerald-800">
                      {totalDepositsMonthlyYield.toFixed(2)} ج
                    </td>
                    <td className="py-2 px-3 font-mono text-rose-700 text-left">
                      {Math.max(0, totalSubsDueThisMonth - totalSubsPaidThisMonth)} ج
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* REPORT 2: Apartments Statement & Arrears                         */}
        {/* ================================================================= */}
        {activeReport === 'apartments_arrears' && (
          <div className="space-y-4">
            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs flex items-center justify-between">
              <span>
                إجمالي الشقق المعروضة في الكشف:{' '}
                <strong>{filteredApartments.length}</strong> من 21 شقة
              </span>
              <span>
                إجمالي المتأخرات المطلوبة:{' '}
                <strong className="text-rose-700 font-mono text-sm">
                  {formatCurrency(
                    filteredApartments.reduce((sum, r) => sum + r.totalRemaining, 0)
                  )}
                </strong>
              </span>
            </div>

            <table className="w-full text-right text-xs border border-slate-200 rounded-xl overflow-hidden">
              <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3">رقم الشقة</th>
                  <th className="py-2.5 px-3">اسم الساكن</th>
                  <th className="py-2.5 px-3">الدور</th>
                  <th className="py-2.5 px-3">نظام الاشتراك</th>
                  <th className="py-2.5 px-3">اشتراك الشهر</th>
                  <th className="py-2.5 px-3">حصة المياه</th>
                  <th className="py-2.5 px-3">عائد الوديعة</th>
                  <th className="py-2.5 px-3">حالة السداد</th>
                  <th className="py-2.5 px-3 text-left">المبلغ المطلوب سداده</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredApartments.map((r) => (
                  <tr key={r.apt.id} className={r.hasArrears ? 'bg-rose-50/30' : ''}>
                    <td className="py-2.5 px-3 font-mono font-bold text-slate-900">
                      {r.apt.unitNumber}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-slate-900">
                      {r.apt.residentName}
                      {r.apt.notes && (
                        <span className="block text-[10px] text-slate-400 font-normal">
                          {r.apt.notes}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-slate-500">{r.apt.floorName}</td>
                    <td className="py-2.5 px-3">
                      {r.apt.isFixedSubscription ? (
                        <span className="text-slate-800 font-semibold">اشتراك ثابت 200 ج</span>
                      ) : (
                        <span className="text-slate-600">اشتراك عام (150 ج)</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono">
                      {r.subDue} ج{' '}
                      {r.subIsPaid ? (
                        <span className="text-emerald-700 font-bold">(مسدد)</span>
                      ) : (
                        <span className="text-rose-600 font-bold">(متبقي)</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono">
                      {r.waterDue > 0 ? (
                        <>
                          {r.waterDue} ج{' '}
                          {r.waterIsPaid ? (
                            <span className="text-emerald-700 font-bold">(مسدد)</span>
                          ) : (
                            <span className="text-rose-600 font-bold">(متبقي)</span>
                          )}
                        </>
                      ) : (
                        <span className="text-slate-400">غير مشترك (0)</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-emerald-700 font-bold">
                      +{r.monthlyDepositYield.toFixed(2)} ج
                    </td>
                    <td className="py-2.5 px-3">
                      {!r.hasArrears ? (
                        <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded font-bold text-[10px]">
                          خالص السداد
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 bg-rose-100 text-rose-800 rounded font-bold text-[10px]">
                          مطلوب سداد
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-bold text-left text-sm">
                      {r.totalRemaining > 0 ? (
                        <span className="text-rose-700">{formatCurrency(r.totalRemaining)}</span>
                      ) : (
                        <span className="text-emerald-600">0.00 ج.م</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* ================================================================= */}
        {/* REPORT 3: Bank Deposits & Certificates Portfolio                 */}
        {/* ================================================================= */}
        {activeReport === 'deposits_yields' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="text-xs text-slate-500 block">إجمالي أصل الودائع:</span>
                <span className="text-xl font-black font-mono text-slate-900 mt-1 block">
                  {totalDepositsPrincipal.toLocaleString()} ج.م
                </span>
                <span className="text-[10px] text-slate-400 block mt-0.5">
                  البنك الأهلي المصري - فرع شمال القاهرة
                </span>
              </div>
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="text-xs text-slate-500 block">إجمالي العائد الشهري:</span>
                <span className="text-xl font-black font-mono text-emerald-700 mt-1 block">
                  {formatCurrency(totalDepositsMonthlyYield)}
                </span>
                <span className="text-[10px] text-emerald-600 block mt-0.5">
                  يصرف شهرياً بعد 30 يوماً من الإصدار
                </span>
              </div>
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="text-xs text-slate-500 block">إجمالي العائد السنوي:</span>
                <span className="text-xl font-black font-mono text-indigo-700 mt-1 block">
                  {formatCurrency(totalDepositsMonthlyYield * 12)}
                </span>
                <span className="text-[10px] text-indigo-600 block mt-0.5">
                  مجموع فوائد الـ {deposits.length} ودائع والشهادات
                </span>
              </div>
              <div className="p-3.5 bg-cyan-50 border border-cyan-200 rounded-xl">
                <span className="text-xs text-cyan-900 block">المرحل لوارد الصندوق العام:</span>
                <span className="text-xl font-black font-mono text-cyan-800 mt-1 block">
                  {formatCurrency(generalTotalDepositYieldsIncome)}
                </span>
                <span className="text-[10px] text-cyan-700 block mt-0.5">
                  محسوب تلقائياً ضمن إيرادات الصندوق العام
                </span>
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="bg-slate-100 px-4 py-2.5 font-bold text-xs text-slate-800">
                بيان الشهادات والودائع البنكية المعتمدة
              </div>
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3">الوديعة / الشهادة</th>
                    <th className="py-2.5 px-3">المبلغ الأصلي</th>
                    <th className="py-2.5 px-3">الفائدة</th>
                    <th className="py-2.5 px-3">تاريخ الإصدار</th>
                    <th className="py-2.5 px-3">تاريخ الاستحقاق</th>
                    <th className="py-2.5 px-3">العائد الشهري</th>
                    <th className="py-2.5 px-3">نطاق المستفيدين</th>
                    <th className="py-2.5 px-3">حالة الاستحقاق</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {deposits.map((dep) => {
                    const monthly = (dep.principal * (dep.annualRate / 100)) / 12;
                    const status = checkDepositMaturity(dep.maturityDate);
                    return (
                      <tr key={dep.id}>
                        <td className="py-2.5 px-3 font-bold text-slate-900">
                          {dep.name}
                          <span className="block text-[10px] text-slate-400 font-normal">
                            {dep.bankName} - {dep.branch}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-900">
                          {dep.principal.toLocaleString()} ج
                        </td>
                        <td className="py-2.5 px-3 font-mono">
                          {dep.annualRate}% {dep.isVariableRate ? '(متغيرة)' : '(ثابتة)'}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-500">{dep.issueDate}</td>
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-800">
                          {dep.maturityDate}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold text-emerald-700">
                          {monthly.toFixed(2)} ج
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">
                          {dep.participantScope === 'all'
                            ? 'جميع الـ 21 شقة'
                            : dep.participantScope === 'specific_resident'
                            ? 'أ/ مينا نظمي (شقة 603)'
                            : 'الـ 17 شقة المشتركة'}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="text-[11px] font-semibold text-slate-700">
                            {status.statusText}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Apartment Yield Share Matrix */}
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="bg-slate-100 px-4 py-2.5 font-bold text-xs text-slate-800">
                جدول توزيع العوائد الشهرية والسنوية على الشقق الـ 21
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-slate-100 text-xs p-3">
                {apartments.map((apt) => {
                  const { totalMonthlyYield } = getApartmentMonthlyDepositYield(apt.id);
                  return (
                    <div key={apt.id} className="p-2 flex items-center justify-between">
                      <div>
                        <span className="font-bold text-slate-900">
                          شقة {apt.unitNumber} - {apt.residentName}
                        </span>
                        <span className="block text-[10px] text-slate-400">
                          الدور {apt.floorName}
                        </span>
                      </div>
                      <div className="text-left font-mono">
                        <span className="font-bold text-emerald-700">
                          {totalMonthlyYield.toFixed(2)} ج/شهر
                        </span>
                        <span className="block text-[10px] text-slate-400">
                          {(totalMonthlyYield * 12).toFixed(2)} ج/سنة
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* REPORT 4: Water Fund & Motor Expenses                            */}
        {/* ================================================================= */}
        {activeReport === 'water_fund' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl">
                <span className="text-xs text-emerald-800 block">إجمالي الوارد لصندوق المياه:</span>
                <span className="text-xl font-black font-mono text-emerald-700 mt-1 block">
                  +{formatCurrency(waterTotalIncome)}
                </span>
              </div>
              <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl">
                <span className="text-xs text-rose-800 block">إجمالي المنصرف فواتير وصيانة:</span>
                <span className="text-xl font-black font-mono text-rose-700 mt-1 block">
                  -{formatCurrency(waterTotalExpenses)}
                </span>
              </div>
              <div className="p-3.5 bg-cyan-50 border border-cyan-200 rounded-xl">
                <span className="text-xs text-cyan-800 block">الرصيد المتاح حالياً بالصندوق:</span>
                <span className="text-xl font-black font-mono text-cyan-800 mt-1 block">
                  {formatCurrency(waterFundBalance)}
                </span>
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="bg-slate-100 px-4 py-2.5 font-bold text-xs text-slate-800 flex items-center justify-between">
                <span>سجل حركة الصندوق (الوارد والمنصرف المعتمد)</span>
                <span className="text-[11px] text-slate-500 font-mono">
                  عدد الحركات: {waterLedger.length} حركة
                </span>
              </div>
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3">التاريخ</th>
                    <th className="py-2.5 px-3">النوع</th>
                    <th className="py-2.5 px-3">بيان الحركة</th>
                    <th className="py-2.5 px-3">الشهر المعني</th>
                    <th className="py-2.5 px-3">رقم الفاتورة / الإيصال</th>
                    <th className="py-2.5 px-3 text-left">المبلغ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {waterLedger.map((item) => (
                    <tr key={item.id}>
                      <td className="py-2.5 px-3 font-mono text-slate-600">{item.date}</td>
                      <td className="py-2.5 px-3">
                        {item.type === 'income' ? (
                          <span className="text-emerald-700 font-bold">وارد</span>
                        ) : (
                          <span className="text-rose-700 font-bold">منصرف</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-900">
                        {item.title}
                        {item.description && (
                          <span className="block text-[10px] text-slate-400 font-normal">
                            {item.description}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-500">
                        {item.month ? `${item.month}/${item.year}` : '-'}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-500">
                        {item.receiptNumber || '-'}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-left tabular-nums">
                        <span
                          className={item.type === 'income' ? 'text-emerald-700' : 'text-rose-700'}
                        >
                          {item.type === 'income' ? '+' : '-'}
                          {formatCurrency(item.amount)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* REPORT 5: Official 2026 Approved Expenses Ledger                 */}
        {/* ================================================================= */}
        {activeReport === 'official_expenses_2026' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="text-xs text-slate-500 block">
                  الرصيد الافتتاحي (محول من 2025):
                </span>
                <span className="text-xl font-black font-mono text-slate-900 mt-1 block">
                  {formatCurrency(officialOpeningBalance2026)}
                </span>
                <span className="text-[10px] text-slate-400 block mt-0.5">
                  رصيد مرحل من العام السابق في 1/1/2026
                </span>
              </div>
              <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl">
                <span className="text-xs text-rose-800 block">
                  إجمالي المنصرفات الموثقة ({officialExpensesList2026.length} بنداً):
                </span>
                <span className="text-xl font-black font-mono text-rose-700 mt-1 block">
                  -{formatCurrency(officialExpensesTotal2026)}
                </span>
                <span className="text-[10px] text-rose-600 block mt-0.5">
                  مرتبات، صيانة، نظافة، كهرباء
                </span>
              </div>
              <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl">
                <span className="text-xs text-emerald-800 block">الرصيد الختامي المتبقي:</span>
                <span
                  className={`text-xl font-black font-mono mt-1 block ${
                    officialNetBalance2026 >= 0 ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {formatCurrency(officialNetBalance2026)}
                </span>
                <span className="text-[10px] text-emerald-700 block mt-0.5">
                  شامل الوارد المحصل ({formatCurrency(officialIncomeTotal2026)})
                </span>
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="bg-slate-100 px-4 py-2.5 font-bold text-xs text-slate-800 flex items-center justify-between">
                <span>تفريغ جدول المنصرفات المعتمد ({officialExpensesList2026.length} بنداً)</span>
                <span className="text-slate-500 text-[11px]">دفتر عمارة أولاد الملك 2026</span>
              </div>
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3">م</th>
                    <th className="py-2.5 px-3">التاريخ</th>
                    <th className="py-2.5 px-3">بيان المنصرف</th>
                    <th className="py-2.5 px-3">المبلغ</th>
                    <th className="py-2.5 px-3 text-left">الرصيد بعد الحركة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {officialExpensesList2026.map((item, index) => {
                    const rowBalance = official2026BalanceById.get(item.id);
                    return (
                      <tr key={item.id} className="hover:bg-slate-50">
                        <td className="py-2 px-3 font-mono text-slate-400">{index + 1}</td>
                        <td className="py-2 px-3 font-mono text-slate-600">{item.date}</td>
                        <td className="py-2 px-3 font-semibold text-slate-900">{item.title}</td>
                        <td className="py-2 px-3 font-mono font-bold text-rose-700">
                          {formatCurrency(item.amount)}
                        </td>
                        <td
                          className={`py-2 px-3 font-mono font-bold text-left ${
                            rowBalance !== undefined && rowBalance < 0
                              ? 'text-rose-700'
                              : 'text-slate-800'
                          }`}
                        >
                          {rowBalance !== undefined ? formatCurrency(rowBalance) : '-'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* REPORT 6: Annual General Fund Report (Separated & Aggregated)     */}
        {/* ================================================================= */}
        {activeReport === 'annual_general_fund' && (
          <div className="space-y-6">
            {/* Separation Notice Banner */}
            <div className="no-print p-3 bg-cyan-50/60 border border-cyan-200 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="text-cyan-950 font-semibold">
                هذا التقرير خاص <strong>بالصندوق العام واشتراكات العمارة فقط</strong> (بند واحد مجمع لكل شقة بدون تفصيل شهري)، وتم فصل حساب المياه والمواتير في تقرير سنوي مستقل.
              </span>
              <button
                onClick={() => setActiveReport('annual_water_fund')}
                className="px-3 py-1.5 bg-cyan-700 hover:bg-cyan-800 text-white rounded-lg font-bold flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
              >
                <Droplet className="w-3.5 h-3.5" />
                <span>عرض التقرير السنوي للمياه والمواتير</span>
              </button>
            </div>

            {/* 4 Executive Annual KPI Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="text-xs text-slate-500 block">
                  الرصيد الافتتاحي (محول من {selectedYear - 1}):
                </span>
                <div className="text-lg sm:text-xl font-black font-mono tabular-nums text-slate-900 mt-1">
                  {formatCurrency(annualOpeningBalance)}
                </div>
                <span className="text-[11px] text-slate-500 block mt-0.5">
                  رصيد بداية السنة المالية في 1/1/{selectedYear}
                </span>
              </div>

              <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-xl">
                <span className="text-xs text-emerald-800 block">إجمالي وارد الصندوق العام:</span>
                <div className="text-lg sm:text-xl font-black font-mono tabular-nums text-emerald-700 mt-1">
                  +{formatCurrency(totalAnnualGeneralIncome)}
                </div>
                <span className="text-[11px] text-emerald-700 block mt-0.5 tabular-nums">
                  اشتراكات: {formatCurrency(totalAnnualSubscriptionIncomeInLedger)} · عوائد ودائع:{' '}
                  {formatCurrency(totalAnnualDepositYieldIncomeInLedger)}
                </span>
              </div>

              <div className="p-4 bg-rose-50/70 border border-rose-200 rounded-xl">
                <span className="text-xs text-rose-800 block">إجمالي المنصرف العام:</span>
                <div className="text-lg sm:text-xl font-black font-mono tabular-nums text-rose-700 mt-1">
                  -{formatCurrency(totalAnnualGeneralExpenses)}
                </div>
                <span className="text-[11px] text-rose-700 block mt-0.5">
                  {annualLedgerExpenseItems.length} حركة صرف معتمدة
                </span>
              </div>

              <div className="p-4 bg-cyan-50/70 border border-cyan-200 rounded-xl">
                <span className="text-xs text-cyan-900 font-bold block">
                  الرصيد الختامي بنهاية {selectedYear}:
                </span>
                <div
                  className={`text-lg sm:text-xl font-black font-mono tabular-nums mt-1 ${
                    annualClosingBalance >= 0 ? 'text-cyan-900' : 'text-rose-700'
                  }`}
                >
                  {formatCurrency(annualClosingBalance)}
                </div>
                <span className="text-[11px] text-cyan-800 block mt-0.5">
                  صافي الحركة: {annualNetOperatingFlow >= 0 ? '+' : ''}
                  {formatCurrency(annualNetOperatingFlow)}
                </span>
              </div>
            </div>

            {/* Tafqeet & Income Breakdown Strip */}
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-slate-500 block font-semibold mb-1">
                  تفقيط الرصيد الختامي للصندوق العام لعام {selectedYear}:
                </span>
                <span className="font-bold text-slate-900">
                  {annualClosingBalance >= 0
                    ? tafqeetArabic(annualClosingBalance)
                    : `عجز بمبلغ ${tafqeetArabic(Math.abs(annualClosingBalance))}`}
                </span>
              </div>
              <div className="border-t md:border-t-0 md:border-r border-slate-200 pt-3 md:pt-0 md:pr-4 grid grid-cols-3 gap-3">
                <div>
                  <span className="text-slate-500 block">وارد الاشتراكات:</span>
                  <span className="font-mono font-bold text-emerald-700 text-sm">
                    {formatCurrency(totalAnnualSubscriptionIncomeInLedger)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">وارد عوائد الودائع:</span>
                  <span className="font-mono font-bold text-cyan-800 text-sm">
                    {formatCurrency(totalAnnualDepositYieldIncomeInLedger)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">متأخرات الاشتراكات:</span>
                  <span className="font-mono font-bold text-rose-700 text-sm">
                    {formatCurrency(Math.max(0, totalAnnualSubsDue - totalAnnualSubsPaid))}
                  </span>
                </div>
              </div>
            </div>

            {/* Section 1: Aggregated Annual Subscriptions per Apartment (ONE row per apartment, no monthly details) */}
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="bg-slate-100 px-4 py-2.5 font-bold text-xs text-slate-800 flex items-center justify-between">
                <span>
                  1. كشف اشتراكات الشقق السنوي لعام {selectedYear} (مجمع في بند واحد لكل شقة)
                </span>
                <span className="font-mono text-emerald-700">
                  إجمالي المحصل بكشف الاشتراكات: {formatCurrency(totalAnnualSubsPaid)}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3 w-10 text-center">م</th>
                      <th className="py-2.5 px-3">الشقة</th>
                      <th className="py-2.5 px-3">اسم الساكن / المالك</th>
                      <th className="py-2.5 px-3">فئة الاشتراك</th>
                      <th className="py-2.5 px-3 text-center">الشهور المسددة</th>
                      <th className="py-2.5 px-3 text-left">المقرر للعام</th>
                      <th className="py-2.5 px-3 text-left">إجمالي المسدد (مجمع)</th>
                      <th className="py-2.5 px-3 text-left">المتبقي عن العام</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {annualApartmentsSubsSummary.map((row, idx) => (
                      <tr key={row.apt.id} className="hover:bg-slate-50">
                        <td className="py-2 px-3 text-center font-mono text-slate-400">
                          {idx + 1}
                        </td>
                        <td className="py-2 px-3 font-mono font-bold text-slate-900">
                          {row.apt.unitNumber}
                        </td>
                        <td className="py-2 px-3 font-semibold text-slate-900">
                          {row.apt.residentName}
                        </td>
                        <td className="py-2 px-3 text-slate-600">
                          {row.apt.isFixedSubscription ? 'اشتراك ثابت (200 ج)' : 'اشتراك عادي (150 ج)'}
                        </td>
                        <td className="py-2 px-3 text-center font-mono text-slate-700">
                          {row.paidMonthsCount} من 12
                        </td>
                        <td className="py-2 px-3 font-mono text-slate-700 text-left tabular-nums">
                          {formatCurrency(row.subsDue)}
                        </td>
                        <td className="py-2 px-3 font-mono font-bold text-emerald-700 text-left tabular-nums">
                          {formatCurrency(row.subsPaid)}
                        </td>
                        <td className="py-2 px-3 font-mono font-bold text-left tabular-nums">
                          <span
                            className={row.remaining > 0 ? 'text-rose-700' : 'text-emerald-700'}
                          >
                            {formatCurrency(row.remaining)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-slate-100 font-bold text-slate-900 border-t-2 border-slate-300">
                    <tr>
                      <td colSpan={5} className="py-2.5 px-3">
                        إجمالي اشتراكات الشقق الـ 21 لعام {selectedYear}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-left tabular-nums">
                        {formatCurrency(totalAnnualSubsDue)}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-emerald-800 text-left tabular-nums">
                        {formatCurrency(totalAnnualSubsPaid)}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-rose-800 text-left tabular-nums">
                        {formatCurrency(Math.max(0, totalAnnualSubsDue - totalAnnualSubsPaid))}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {/* Section 2: Aggregated Bank Deposit Yields Credited to General Fund */}
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="bg-slate-100 px-4 py-2.5 font-bold text-xs text-slate-800 flex items-center justify-between">
                <span>
                  2. عوائد الودائع البنكية الواردة للصندوق العام لعام {selectedYear} (مجمعة لكل شهادة)
                </span>
                <span className="font-mono text-emerald-700">
                  الإجمالي: +{formatCurrency(totalAnnualDepositYieldIncomeInLedger)}
                </span>
              </div>
              {annualDepositYieldsBreakdown.length === 0 ? (
                <div className="p-5 text-center text-xs text-slate-500">
                  لا توجد عوائد ودائع مسجلة بالصندوق العام لعام {selectedYear}
                </div>
              ) : (
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3">اسم الشهادة / الوديعة</th>
                      <th className="py-2.5 px-3 text-left">أصل الوديعة</th>
                      <th className="py-2.5 px-3 text-center">سعر الفائدة</th>
                      <th className="py-2.5 px-3 text-center">عدد الدفعات المستحقة</th>
                      <th className="py-2.5 px-3 text-left">إجمالي العائد الوارد للعام</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {annualDepositYieldsBreakdown.map((depRow) => (
                      <tr key={depRow.key} className="hover:bg-slate-50">
                        <td className="py-2 px-3 font-bold text-slate-900">{depRow.depositName}</td>
                        <td className="py-2 px-3 font-mono text-slate-700 text-left tabular-nums">
                          {depRow.principal > 0 ? formatCurrency(depRow.principal) : '-'}
                        </td>
                        <td className="py-2 px-3 text-center font-mono text-slate-700">
                          {depRow.annualRate > 0 ? `${depRow.annualRate}%` : '-'}
                        </td>
                        <td className="py-2 px-3 text-center font-mono text-slate-600">
                          {depRow.payoutsCount} دفعة
                        </td>
                        <td className="py-2 px-3 font-mono font-bold text-emerald-700 text-left tabular-nums">
                          +{formatCurrency(depRow.totalAmount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-slate-100 font-bold text-slate-900 border-t-2 border-slate-300">
                    <tr>
                      <td colSpan={4} className="py-2.5 px-3">
                        إجمالي عوائد الودائع البنكية المضافة لوارد الصندوق العام ({selectedYear})
                      </td>
                      <td className="py-2.5 px-3 font-mono text-emerald-800 text-left tabular-nums">
                        +{formatCurrency(totalAnnualDepositYieldIncomeInLedger)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              )}
            </div>

            {/* Section 3: Expenses Breakdown by Category */}
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="bg-slate-100 px-4 py-2.5 font-bold text-xs text-slate-800 flex items-center justify-between">
                <span>3. تحليل المصروفات السنوية للصندوق العام حسب البند ({selectedYear})</span>
                <span className="font-mono text-rose-700">
                  الإجمالي: {formatCurrency(totalAnnualGeneralExpenses)}
                </span>
              </div>
              {expenseCategoriesSummary.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  لا توجد مصروفات مسجلة في الصندوق العام لعام {selectedYear}
                </div>
              ) : (
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3">بند / تصنيف المصروف</th>
                      <th className="py-2.5 px-3 text-center">عدد الحركات</th>
                      <th className="py-2.5 px-3">التوزيع النسبي</th>
                      <th className="py-2.5 px-3 text-left">النسبة %</th>
                      <th className="py-2.5 px-3 text-left">إجمالي المبلغ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {expenseCategoriesSummary.map((cat) => (
                      <tr key={cat.category} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-bold text-slate-900">{cat.label}</td>
                        <td className="py-2.5 px-3 text-center font-mono text-slate-600">
                          {cat.count}
                        </td>
                        <td className="py-2.5 px-3 w-48">
                          <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-cyan-700 rounded-full"
                              style={{ width: `${Math.min(100, cat.percentage)}%` }}
                            />
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-mono font-semibold text-slate-700 text-left tabular-nums">
                          {cat.percentage}%
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold text-rose-700 text-left tabular-nums">
                          {formatCurrency(cat.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-slate-100 font-bold text-slate-900 border-t-2 border-slate-300">
                    <tr>
                      <td className="py-2.5 px-3">الإجمالي الكلي للمصروفات</td>
                      <td className="py-2.5 px-3 text-center font-mono">
                        {annualLedgerExpenseItems.length}
                      </td>
                      <td className="py-2.5 px-3"></td>
                      <td className="py-2.5 px-3 font-mono text-left">100%</td>
                      <td className="py-2.5 px-3 font-mono text-rose-800 text-left tabular-nums">
                        {formatCurrency(totalAnnualGeneralExpenses)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              )}
            </div>

            {/* Section 4: Condensed General Ledger Statement (Aggregated Subscriptions & Deposit Yields + Expenses) */}
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="bg-slate-100 px-4 py-2.5 font-bold text-xs text-slate-800 flex items-center justify-between">
                <span>
                  4. بيان حركة الصندوق العام السنوي لعام {selectedYear} (الاشتراكات وعوائد الودائع مجمعة)
                </span>
                <span className="font-mono text-slate-600">
                  عدد البنود: {filteredAnnualChronologicalEntries.length} بند
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3 w-10 text-center">م</th>
                      <th className="py-2 px-3">التاريخ</th>
                      <th className="py-2 px-3">النوع</th>
                      <th className="py-2 px-3">التصنيف</th>
                      <th className="py-2 px-3">البيان والتفاصيل</th>
                      <th className="py-2 px-3 text-left">المبلغ</th>
                      <th className="py-2 px-3 text-left">الرصيد التراكمي</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    <tr className="bg-amber-50/50 font-semibold">
                      <td className="py-2 px-3 text-center font-mono text-slate-400">-</td>
                      <td className="py-2 px-3 font-mono text-slate-600">{selectedYear}-01-01</td>
                      <td className="py-2 px-3 text-slate-700">رصيد مرحل</td>
                      <td className="py-2 px-3 text-slate-500">افتتاح العام</td>
                      <td className="py-2 px-3 text-slate-900">
                        الرصيد الافتتاحي المحول من العام السابق ({selectedYear - 1})
                      </td>
                      <td className="py-2 px-3 font-mono text-left text-slate-800 tabular-nums">
                        {formatCurrency(annualOpeningBalance)}
                      </td>
                      <td className="py-2 px-3 font-mono font-bold text-left text-slate-900 tabular-nums">
                        {formatCurrency(annualOpeningBalance)}
                      </td>
                    </tr>
                    {filteredAnnualChronologicalEntries.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-6 text-center text-slate-500">
                          لا توجد حركات مسجلة تطابق التصفية المحددة لعام {selectedYear}
                        </td>
                      </tr>
                    ) : (
                      filteredAnnualChronologicalEntries.map((item, idx) => (
                        <tr
                          key={item.id}
                          className={
                            item.id.startsWith('agg-subs-') || item.id.startsWith('agg-dep-')
                              ? 'bg-emerald-50/40 font-semibold'
                              : 'hover:bg-slate-50'
                          }
                        >
                          <td className="py-2 px-3 text-center font-mono text-slate-400">
                            {idx + 1}
                          </td>
                          <td className="py-2 px-3 font-mono text-slate-600 whitespace-nowrap">
                            {item.date}
                          </td>
                          <td className="py-2 px-3 font-bold">
                            {item.type === 'income' ? (
                              <span className="text-emerald-700">وارد</span>
                            ) : (
                              <span className="text-rose-700">منصرف</span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-slate-600">
                            {GENERAL_CATEGORY_LABELS[item.category] || 'مصروفات عامة'}
                          </td>
                          <td className="py-2 px-3 font-medium text-slate-900">
                            {item.title}
                            {item.description && (
                              <span className="block text-[10px] text-slate-400 font-normal">
                                {item.description}
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 font-mono font-bold text-left tabular-nums">
                            <span
                              className={
                                item.type === 'income' ? 'text-emerald-700' : 'text-rose-700'
                              }
                            >
                              {item.type === 'income' ? '+' : '-'}
                              {formatCurrency(item.amount)}
                            </span>
                          </td>
                          <td className="py-2 px-3 font-mono font-bold text-slate-900 text-left tabular-nums">
                            {formatCurrency(item.computedBalanceAfter)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* REPORT 7: Separate Annual Water & Motors Report                   */}
        {/* ================================================================= */}
        {activeReport === 'annual_water_fund' && (
          <div className="space-y-6">
            {/* Separation Notice Banner */}
            <div className="no-print p-3 bg-cyan-50/60 border border-cyan-200 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="text-cyan-950 font-semibold">
                هذا التقرير مخصص <strong>لحساب المياه والمواتير المستقل فقط</strong> لعام {selectedYear} (بند واحد مجمع لكل شقة بدون تفصيل شهري)، ومفصول تماماً عن الصندوق العام.
              </span>
              <button
                onClick={() => setActiveReport('annual_general_fund')}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-900 text-white rounded-lg font-bold flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
              >
                <Wallet className="w-3.5 h-3.5" />
                <span>الانتقال إلى التقرير السنوي للصندوق العام</span>
              </button>
            </div>

            {/* 4 Executive Annual Water KPI Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="text-xs text-slate-500 block">إجمالي فواتير المياه ({selectedYear}):</span>
                <div className="text-lg sm:text-xl font-black font-mono tabular-nums text-slate-900 mt-1">
                  {formatCurrency(annualWaterBillsTotal)}
                </div>
                <span className="text-[11px] text-slate-500 block mt-0.5">
                  صيانة المواتير: {formatCurrency(annualWaterMaintTotal)}
                </span>
              </div>

              <div className="p-4 bg-rose-50/70 border border-rose-200 rounded-xl">
                <span className="text-xs text-rose-800 block">إجمالي مصروفات المياه والمواتير:</span>
                <div className="text-lg sm:text-xl font-black font-mono tabular-nums text-rose-700 mt-1">
                  -{formatCurrency(annualWaterExpensesTotal)}
                </div>
                <span className="text-[11px] text-rose-700 block mt-0.5">
                  مقسمة على {totalWaterShares} حصة مشاركة
                </span>
              </div>

              <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-xl">
                <span className="text-xs text-emerald-800 block">إجمالي المحصل من الشقق ({selectedYear}):</span>
                <div className="text-lg sm:text-xl font-black font-mono tabular-nums text-emerald-700 mt-1">
                  +{formatCurrency(annualWaterCollectedTotal)}
                </div>
                <span className="text-[11px] text-emerald-700 block mt-0.5">
                  المتبقي على الشقق: {formatCurrency(totalAnnualWaterRemainingAllApts)}
                </span>
              </div>

              <div className="p-4 bg-cyan-50/70 border border-cyan-200 rounded-xl">
                <span className="text-xs text-cyan-900 font-bold block">صافي موقف صندوق المياه:</span>
                <div
                  className={`text-lg sm:text-xl font-black font-mono tabular-nums mt-1 ${
                    annualWaterNetBalance >= 0 ? 'text-cyan-900' : 'text-rose-700'
                  }`}
                >
                  {formatCurrency(annualWaterNetBalance)}
                </div>
                <span className="text-[11px] text-cyan-800 block mt-0.5">
                  فائض / عجز التشغيل للعام
                </span>
              </div>
            </div>

            {/* Section 1: Aggregated Annual Water & Motors per Apartment (ONE row per apartment, no monthly breakdown) */}
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="bg-slate-100 px-4 py-2.5 font-bold text-xs text-slate-800 flex items-center justify-between">
                <span>
                  1. كشف حساب الشقق السنوي للمياه والمواتير لعام {selectedYear} (مجمع في بند واحد لكل شقة)
                </span>
                <span className="font-mono text-cyan-900">
                  إجمالي الحصص الفعالة: {totalWaterShares} حصة
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3 w-10 text-center">م</th>
                      <th className="py-2.5 px-3">الشقة</th>
                      <th className="py-2.5 px-3">اسم الساكن / المالك</th>
                      <th className="py-2.5 px-3 text-center">حصة المياه</th>
                      <th className="py-2.5 px-3 text-left">إجمالي المستحق للعام</th>
                      <th className="py-2.5 px-3 text-left">إجمالي المسدد (مجمع)</th>
                      <th className="py-2.5 px-3 text-left">المتبقي (المديونية)</th>
                      <th className="py-2.5 px-3 text-center">الحالة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {annualWaterApartmentsSummary.map((row, idx) => (
                      <tr
                        key={row.apt.id}
                        className={!row.isParticipating ? 'bg-slate-50/60 text-slate-400' : 'hover:bg-slate-50'}
                      >
                        <td className="py-2 px-3 text-center font-mono text-slate-400">
                          {idx + 1}
                        </td>
                        <td className="py-2 px-3 font-mono font-bold text-slate-900">
                          {row.apt.unitNumber}
                        </td>
                        <td className="py-2 px-3 font-semibold text-slate-900">
                          {row.apt.residentName}
                        </td>
                        <td className="py-2 px-3 text-center font-mono">
                          {row.isParticipating ? (
                            <span className="font-bold text-cyan-800">
                              {row.share === 0.5 ? 'نصف حصة (0.5)' : `${row.share} حصة`}
                            </span>
                          ) : (
                            <span className="text-slate-400">غير مشترك</span>
                          )}
                        </td>
                        <td className="py-2 px-3 font-mono text-slate-700 text-left tabular-nums">
                          {row.isParticipating ? formatCurrency(row.dueYear) : '-'}
                        </td>
                        <td className="py-2 px-3 font-mono font-bold text-emerald-700 text-left tabular-nums">
                          {row.isParticipating ? formatCurrency(row.paidYear) : '-'}
                        </td>
                        <td className="py-2 px-3 font-mono font-bold text-left tabular-nums">
                          {row.isParticipating ? (
                            <span
                              className={row.remaining > 0 ? 'text-rose-700' : 'text-emerald-700'}
                            >
                              {formatCurrency(row.remaining)}
                            </span>
                          ) : (
                            '-'
                          )}
                        </td>
                        <td className="py-2 px-3 text-center">
                          {!row.isParticipating ? (
                            <span className="text-[11px] text-slate-400">معفى</span>
                          ) : row.isSettled ? (
                            <span className="text-[11px] font-bold text-emerald-700">خالص السداد</span>
                          ) : (
                            <span className="text-[11px] font-bold text-rose-700">مطلوب سداد</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-slate-100 font-bold text-slate-900 border-t-2 border-slate-300">
                    <tr>
                      <td colSpan={4} className="py-2.5 px-3">
                        إجمالي حساب المياه والمواتير لعام {selectedYear}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-left tabular-nums">
                        {formatCurrency(totalAnnualWaterDueAllApts)}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-emerald-800 text-left tabular-nums">
                        {formatCurrency(totalAnnualWaterPaidAllApts)}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-rose-800 text-left tabular-nums">
                        {formatCurrency(totalAnnualWaterRemainingAllApts)}
                      </td>
                      <td></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {/* Section 2: Water & Motors Expenses Summary for Selected Year */}
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="bg-slate-100 px-4 py-2.5 font-bold text-xs text-slate-800 flex items-center justify-between">
                <span>
                  2. بيان فواتير المياه وصيانة المواتير لعام {selectedYear}
                </span>
                <span className="font-mono text-rose-700">
                  إجمالي المنصرف: {formatCurrency(annualWaterExpensesTotal)}
                </span>
              </div>
              {waterExpenseItemsInYear.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  لا توجد فواتير أو مصروفات صيانة مواتير مسجلة لعام {selectedYear}
                </div>
              ) : (
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3 w-10 text-center">م</th>
                      <th className="py-2.5 px-3">التاريخ</th>
                      <th className="py-2.5 px-3">النوع</th>
                      <th className="py-2.5 px-3">البند والتفاصيل</th>
                      <th className="py-2.5 px-3 text-left">المبلغ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {waterExpenseItemsInYear.map((item, idx) => (
                      <tr key={item.id} className="hover:bg-slate-50">
                        <td className="py-2 px-3 text-center font-mono text-slate-400">
                          {idx + 1}
                        </td>
                        <td className="py-2 px-3 font-mono text-slate-600">{item.date}</td>
                        <td className="py-2 px-3 text-slate-700">
                          {item.category === 'bill' ? 'فاتورة مياه' : 'صيانة مواتير'}
                        </td>
                        <td className="py-2 px-3 font-semibold text-slate-900">{item.title}</td>
                        <td className="py-2 px-3 font-mono font-bold text-rose-700 text-left tabular-nums">
                          {formatCurrency(item.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}


        {/* ================================================================= */}
        {/* Official Sign-off and Authorization Footer                        */}
        {/* ================================================================= */}
        <div className="pt-8 border-t-2 border-slate-200 grid grid-cols-3 gap-6 text-center text-xs">
          <div>
            <span className="text-slate-500 block mb-1">إعداد أمين الصندوق:</span>
            <div className="h-10 border-b border-dashed border-slate-300 flex items-center justify-center font-bold text-slate-800">
              {settings.treasurerName || 'إدارة العمارة'}
            </div>
            <span className="text-[10px] text-slate-400 mt-1 block">التوقيع والتاريخ</span>
          </div>

          <div>
            <span className="text-slate-500 block mb-1">مراجعة مندوب السكان:</span>
            <div className="h-10 border-b border-dashed border-slate-300 flex items-center justify-center font-semibold text-slate-600">
              ..........................
            </div>
            <span className="text-[10px] text-slate-400 mt-1 block">التوقيع والتاريخ</span>
          </div>

          <div>
            <span className="text-slate-500 block mb-1">اعتماد مجلس اتحاد الشاغلين:</span>
            <div className="h-10 border-b border-dashed border-slate-300 flex items-center justify-center font-bold text-slate-800">
              عمارة أولاد الملك
            </div>
            <span className="text-[10px] text-slate-400 mt-1 block">خاتم الإدارة</span>
          </div>
        </div>
      </div>
    </div>
  );
};
