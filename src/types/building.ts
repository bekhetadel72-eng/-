export interface Apartment {
  id: string; // e.g., '101'
  floor: number; // 1 to 7
  floorName: string; // الأول، الثاني، ...
  unitNumber: string; // '101', '102', ...
  residentName: string;
  phone?: string;
  notes?: string;
  isFixedSubscription: boolean; // true for: عصام فتحي (702), محسن (103), د/احمد محمد (101), د/سمير (501)
  fixedSubscriptionAmount: number; // 200 EGP
  waterShare: number; // 0 for non-participating, 0.5 for مدحت عجيب (203), 1 for full share
  customMonthlySubOverride?: { [yearMonth: string]: number }; // optional manual override per YYYY-MM
  createdAt?: string;
}

export interface Deposit {
  id: string;
  name: string; // e.g. "وديعة البنك الأهلي المصري فرع شمال القاهرة"
  principal: number; // 250000, 85000, 15000, 10000
  annualRate: number; // percentage, e.g. 16 or 18.5
  isVariableRate: boolean; // e.g. 18.5% متغيرة
  issueDate: string; // YYYY-MM-DD e.g. "2026-02-14"
  maturityDate: string; // YYYY-MM-DD e.g. "2029-02-15"
  bankName: string; // "البنك الأهلي المصري"
  branch: string; // "فرع شمال القاهرة"
  payoutFrequency: 'monthly' | 'quarterly' | 'annually'; // default 'monthly'
  payoutDelayDays: number; // e.g. 30 days
  participantScope: 'all' | 'custom' | 'specific_resident';
  participantAptIds: string[]; // apartment IDs participating
  specificResidentName?: string; // e.g. "أ/ مينا نظمي" for deposit 3
  notes?: string;
  status: 'active' | 'renewed' | 'matured' | 'liquidated';
  creditedToGeneralFund?: boolean; // default true: periodic yields automatically enter General Fund income
  renewalHistory?: {
    renewedAt: string;
    previousMaturityDate: string;
    newMaturityDate: string;
    newRate?: number;
  }[];
}

export interface SubscriptionPayment {
  id: string;
  aptId: string;
  year: number; // e.g. 2026
  month: number; // 1 to 12
  dueAmount: number;
  paidAmount: number;
  isPaid: boolean;
  paidDate?: string;
  receiptNumber?: string;
  notes?: string;
  collectedBy?: string;
}

export interface WaterLedgerItem {
  id: string;
  type: 'income' | 'expense'; // وارد / منصرف
  category: 'subscription' | 'bill' | 'motor_repair' | 'spare_parts' | 'technician' | 'electricity' | 'other';
  amount: number;
  date: string;
  title: string;
  description?: string;
  aptId?: string; // if paid by specific apartment
  receiptNumber?: string;
  year?: number;
  month?: number;
  assessmentId?: string; // e.g. "wa-2026-03"
  assessmentField?: 'bill' | 'maintenance' | 'payment';
}

export interface WaterApartmentPayment {
  aptId: string;
  share: number; // 1.0 or 0.5
  dueAmount: number;
  paidAmount: number;
  isPaid: boolean;
  paidDate?: string;
  receiptNumber?: string;
  notes?: string;
}

export interface WaterMonthlyAssessment {
  id: string; // e.g. "wa-2026-03"
  year: number;
  month: number;
  billAmount: number; // فاتورة مياه الشهر
  maintenanceAmount: number; // صيانة مواتير وقطع غيار
  totalAmount: number;
  totalShares: number;
  costPerShare: number;
  billDate?: string;
  notes?: string;
  payments: { [aptId: string]: WaterApartmentPayment };
}

export interface GeneralLedgerItem {
  id: string;
  type: 'income' | 'expense';
  category: 'subscription' | 'elevator' | 'stair_electricity' | 'doorman_salary' | 'cleaning' | 'maintenance' | 'deposit_return' | 'emergency' | 'other';
  amount: number;
  date: string;
  title: string;
  description?: string;
  aptId?: string;
  depositId?: string; // link to source bank deposit for automatic yield tracking
  receiptNumber?: string;
  balanceAfter?: number;
}

export interface BuildingSettings {
  buildingName: string;
  address: string;
  floorsCount: number;
  treasurerName: string;
  treasurerPhone: string;
  standardSubsJanFeb: number; // 293.75
  standardSubsMarchOnward: number; // 150.00
  fixedFourSubsAmount: number; // 200.00
}

export interface ApartmentWaterMonthRecord {
  year: number;
  month: number;
  monthLabel: string;
  billAmount: number;
  maintenanceAmount: number;
  totalMonthExpenses: number;
  costPerShare: number;
  share: number;
  dueAmount: number;
  paidAmount: number;
  remainingDue: number;
  isPaid: boolean;
  paidDate?: string;
  receiptNumber?: string;
  notes?: string;
}

export interface CumulativeWaterDebtReportItem {
  aptId: string;
  unitNumber: string;
  residentName: string;
  floorName: string;
  waterShare: number;
  isParticipating: boolean;
  totalDueToDate: number;
  totalPaidToDate: number;
  netDebtToDate: number;
  excessCredit: number;
  unpaidMonthsCount: number;
  paidMonthsCount: number;
  unpaidMonthsLabels: string[];
  monthsBreakdown: ApartmentWaterMonthRecord[];
}

export type InvoiceCategory =
  | 'electricity'
  | 'water_bill'
  | 'elevator'
  | 'maintenance'
  | 'cleaning'
  | 'doorman'
  | 'spare_parts'
  | 'emergency'
  | 'other';

export type InvoiceFund = 'general' | 'water' | 'other';

export type InvoiceStatus = 'paid' | 'pending' | 'overdue';

export interface InvoiceRecord {
  id: string;
  invoiceNumber: string;
  title: string;
  vendorName: string;
  category: InvoiceCategory;
  fundType: InvoiceFund;
  amount: number;
  invoiceDate: string; // YYYY-MM-DD
  dueDate?: string; // YYYY-MM-DD
  status: InvoiceStatus;
  paidDate?: string;
  paymentMethod?: 'cash' | 'transfer' | 'bank_check' | 'other';
  linkedLedgerId?: string;
  attachmentDataUrl?: string;
  attachmentName?: string;
  notes?: string;
  createdAt: string;
}
