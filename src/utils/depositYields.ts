import { Deposit, GeneralLedgerItem } from '../types/building';
import { getArabicMonthName } from './arabicNumbers';

export const DEPOSIT_YIELD_LEDGER_PREFIX = 'gl-dep-yield-';
export const DEFAULT_LEDGER_START_DATE = '2026-01-01';

export function getLocalTodayYMD(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseYMD(dateStr?: string): { year: number; month: number; day: number } | null {
  if (!dateStr) return null;
  const parts = dateStr.split('-');
  if (parts.length !== 3) return null;
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10);
  const day = parseInt(parts[2], 10);
  if (!year || !month || !day) return null;
  return { year, month, day };
}

function formatYMD(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

function addMonthsClamped(
  base: { year: number; month: number; day: number },
  monthsToAdd: number
): string {
  const zeroBasedMonth = base.month - 1 + monthsToAdd;
  const targetYear = base.year + Math.floor(zeroBasedMonth / 12);
  const targetMonth = ((zeroBasedMonth % 12) + 12) % 12 + 1;
  const maxDay = daysInMonth(targetYear, targetMonth);
  const targetDay = Math.min(base.day, maxDay);
  return formatYMD(targetYear, targetMonth, targetDay);
}

function addDaysYMD(dateStr: string, days: number): string {
  const parsed = parseYMD(dateStr);
  if (!parsed) return dateStr;
  const dt = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day + days));
  return formatYMD(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function getDepositPeriodicYield(deposit: Deposit): number {
  const annualYield = deposit.principal * (deposit.annualRate / 100);
  if (deposit.payoutFrequency === 'annually') {
    return +annualYield.toFixed(2);
  }
  if (deposit.payoutFrequency === 'quarterly') {
    return +(annualYield / 4).toFixed(2);
  }
  return +(annualYield / 12).toFixed(2);
}

export function getDepositMonthlyYield(deposit: Deposit): number {
  if (deposit.status === 'liquidated') return 0;
  return +((deposit.principal * (deposit.annualRate / 100)) / 12).toFixed(2);
}

export function getDepositScheduledPayoutDates(
  deposit: Deposit,
  minDate: string = DEFAULT_LEDGER_START_DATE,
  maxDate: string = getLocalTodayYMD()
): string[] {
  if (deposit.status === 'liquidated' || deposit.creditedToGeneralFund === false) {
    return [];
  }

  const issue = parseYMD(deposit.issueDate);
  if (!issue) return [];

  const stepMonths =
    deposit.payoutFrequency === 'annually'
      ? 12
      : deposit.payoutFrequency === 'quarterly'
      ? 3
      : 1;

  const upperBound =
    deposit.maturityDate && deposit.maturityDate < maxDate ? deposit.maturityDate : maxDate;

  const delayFloor =
    deposit.payoutDelayDays && deposit.payoutDelayDays > 31
      ? addDaysYMD(deposit.issueDate, deposit.payoutDelayDays)
      : deposit.issueDate;

  const dates: string[] = [];
  for (let k = 1; k <= 240; k++) {
    const payoutDate = addMonthsClamped(issue, k * stepMonths);
    if (payoutDate > upperBound) break;
    if (payoutDate < minDate) continue;
    if (k === 1 && payoutDate < delayFloor) continue;
    dates.push(payoutDate);
  }

  return dates;
}

export function buildExpectedDepositYieldItems(
  deposits: Deposit[],
  minDate: string = DEFAULT_LEDGER_START_DATE,
  maxDate: string = getLocalTodayYMD()
): GeneralLedgerItem[] {
  const items: GeneralLedgerItem[] = [];

  deposits.forEach((dep) => {
    const payoutAmount = getDepositPeriodicYield(dep);
    if (payoutAmount <= 0) return;

    const dates = getDepositScheduledPayoutDates(dep, minDate, maxDate);
    dates.forEach((payoutDate) => {
      const parsed = parseYMD(payoutDate);
      const monthName = parsed ? getArabicMonthName(parsed.month) : '';
      const periodTag = parsed
        ? `${parsed.year}${String(parsed.month).padStart(2, '0')}`
        : payoutDate.replace(/-/g, '');
      const shortDepId = dep.id.replace(/^dep-/, '');
      const hasCurrentRateInName = dep.name.includes(`${dep.annualRate}%`);
      const title = hasCurrentRateInName
        ? `عائد ${dep.name}`
        : `عائد ${dep.name} (فائدة ${dep.annualRate}%)`;

      items.push({
        id: `${DEPOSIT_YIELD_LEDGER_PREFIX}${dep.id}-${payoutDate}`,
        type: 'income',
        category: 'deposit_return',
        amount: payoutAmount,
        date: payoutDate,
        depositId: dep.id,
        title,
        description: `عائد دوري تلقائي لوديعة بمبلغ ${dep.principal.toLocaleString('en-US')} ج.م - استحقاق ${monthName} ${parsed?.year || ''}`,
        receiptNumber: `DEP-${shortDepId}-${periodTag}`,
      });
    });
  });

  return items;
}

export function reconcileDepositYieldsInLedger(
  ledger: GeneralLedgerItem[],
  deposits: Deposit[],
  suppressedIds: string[] = [],
  minDate: string = DEFAULT_LEDGER_START_DATE,
  maxDate: string = getLocalTodayYMD()
): GeneralLedgerItem[] {
  const suppressedSet = new Set(suppressedIds);
  const expectedItems = buildExpectedDepositYieldItems(deposits, minDate, maxDate).filter(
    (item) => !suppressedSet.has(item.id)
  );
  const expectedById = new Map(expectedItems.map((item) => [item.id, item]));

  // Keep all non-auto-deposit-yield entries intact
  const nonAutoEntries = ledger.filter((item) => !item.id.startsWith(DEPOSIT_YIELD_LEDGER_PREFIX));

  // Preserve order of still-valid auto entries (with refreshed rate/principal/name if deposit changed)
  const existingValidAutoIds = new Set<string>();
  const refreshedExistingAuto = ledger
    .filter((item) => item.id.startsWith(DEPOSIT_YIELD_LEDGER_PREFIX))
    .reduce<GeneralLedgerItem[]>((acc, item) => {
      const expected = expectedById.get(item.id);
      if (expected) {
        existingValidAutoIds.add(item.id);
        acc.push(expected);
      }
      return acc;
    }, []);

  const missingNewAuto = expectedItems.filter((item) => !existingValidAutoIds.has(item.id));

  return [...missingNewAuto, ...refreshedExistingAuto, ...nonAutoEntries];
}
