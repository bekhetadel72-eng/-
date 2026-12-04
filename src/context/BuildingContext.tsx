import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import {
  Apartment,
  Deposit,
  SubscriptionPayment,
  WaterLedgerItem,
  GeneralLedgerItem,
  BuildingSettings,
  WaterMonthlyAssessment,
  WaterApartmentPayment,
  CumulativeWaterDebtReportItem,
  InvoiceRecord,
} from '../types/building';
import {
  INITIAL_SETTINGS,
  INITIAL_APARTMENTS,
  INITIAL_DEPOSITS,
  INITIAL_WATER_LEDGER,
  INITIAL_GENERAL_LEDGER,
} from '../data/initialData';
import { checkDepositMaturity, DepositMaturityStatus, getArabicMonthName } from '../utils/arabicNumbers';
import {
  DEPOSIT_YIELD_LEDGER_PREFIX,
  reconcileDepositYieldsInLedger,
} from '../utils/depositYields';
import {
  SUPABASE_TABLE,
  deleteRowFromClientSupabase,
  fetchRowsFromClientSupabase,
  isClientSupabaseConfigured,
  supabase,
  translateSupabaseError,
  upsertRowsToClientSupabase,
} from '../lib/supabase';
import {
  BuildingStatePayload,
  SupabaseTableRow,
  buildAllSyncRows,
  buildIndividualRecordRow,
  buildSnapshotRow,
  rowsToBuildingPayload,
} from '../lib/supabaseMapper';

export type ServerSyncStatus = 'synced' | 'saving' | 'error' | 'loading';

export interface SupabaseConnectionStatus {
  configured: boolean;
  connected: boolean;
  tableName: string;
  mode: 'supabase' | 'local_disk';
  rowCount?: number;
}

export interface ServerBackupMeta {
  id: string;
  filename: string;
  createdAt: string;
  reason: 'manual' | 'auto-daily' | 'pre-restore' | 'pre-reset';
  label: string;
  sizeBytes: number;
  counts: {
    apartments: number;
    deposits: number;
    payments: number;
    waterLedger: number;
    waterAssessments: number;
    generalLedger: number;
    invoices?: number;
  };
}

export interface BackupPreviewInfo {
  valid: boolean;
  exportedAt?: string;
  buildingName?: string;
  counts?: {
    apartments: number;
    deposits: number;
    payments: number;
    waterLedger: number;
    waterAssessments: number;
    generalLedger: number;
    invoices?: number;
  };
}

export interface ExternalSyncConfig {
  endpointUrl: string;
  autoSync: boolean;
  lastSyncedAt: string | null;
  lastSyncStatus: 'idle' | 'success' | 'error';
  lastSyncMessage: string | null;
  hasEnvApiKey: boolean;
  publicReadEndpoint: string;
  publicSummaryEndpoint: string;
}

interface BuildingContextType {
  // State
  settings: BuildingSettings;
  apartments: Apartment[];
  deposits: Deposit[];
  payments: SubscriptionPayment[];
  waterLedger: WaterLedgerItem[];
  waterAssessments: WaterMonthlyAssessment[];
  generalLedger: GeneralLedgerItem[];
  invoices: InvoiceRecord[];

  // Server Disk & Supabase Persistence
  syncStatus: ServerSyncStatus;
  lastSavedAt: string | null;
  dbLoading: boolean;
  isMutating: boolean;
  dbError: string | null;
  clearDbError: () => void;
  supabaseStatus: SupabaseConnectionStatus;
  refreshFromDatabase: () => Promise<boolean>;
  seedInitialDataToSupabase: () => Promise<boolean>;
  saveToServerNow: () => Promise<boolean>;
  serverBackups: ServerBackupMeta[];
  refreshServerBackups: () => Promise<void>;
  createServerBackup: (label?: string) => Promise<boolean>;
  restoreServerBackup: (id: string) => Promise<boolean>;
  deleteServerBackup: (id: string) => Promise<boolean>;
  inspectBackupJSON: (jsonStr: string) => BackupPreviewInfo;

  // External Website Sync (API / Webhook)
  externalSyncConfig: ExternalSyncConfig | null;
  refreshExternalSyncStatus: () => Promise<void>;
  saveExternalSyncConfig: (
    endpointUrl: string,
    autoSync: boolean
  ) => Promise<{ ok: boolean; error?: string }>;
  testExternalSyncConnection: (
    endpointUrl?: string
  ) => Promise<{ ok: boolean; message: string }>;
  pushToExternalSite: () => Promise<{ ok: boolean; message: string }>;
  pullFromExternalSite: () => Promise<{ ok: boolean; message: string }>;

  // Selected filters / month
  selectedYear: number;
  selectedMonth: number;
  setSelectedYear: (y: number) => void;
  setSelectedMonth: (m: number) => void;

  // Computations
  calculateMonthlyDue: (apt: Apartment, year: number, month: number) => number;
  getPaymentForApt: (aptId: string, year: number, month: number) => SubscriptionPayment;
  getApartmentMonthlyDepositYield: (aptId: string) => {
    totalMonthlyYield: number;
    breakdown: { depositName: string; amount: number; principal: number }[];
  };
  totalDepositsPrincipal: number;
  totalDepositsMonthlyYield: number;
  waterFundBalance: number;
  waterTotalIncome: number;
  waterTotalExpenses: number;
  generalFundBalance: number;
  generalTotalIncome: number;
  generalTotalExpenses: number;
  generalOpeningBalance: number;
  generalTotalSubscriptionsIncome: number;
  generalTotalDepositYieldsIncome: number;
  generalOtherIncome: number;
  urgentDepositAlerts: { deposit: Deposit; status: DepositMaturityStatus }[];
  totalWaterShares: number;

  // Water Cumulative Debt
  getCumulativeWaterDebtReport: () => CumulativeWaterDebtReportItem[];
  recordCumulativeWaterPayment: (
    aptId: string,
    amount: number,
    notes?: string,
    customDate?: string
  ) => void;
  getRecordedWaterMonths: () => { year: number; month: number }[];

  // Actions
  updateSettings: (newSettings: Partial<BuildingSettings>) => void;
  updateApartment: (apt: Apartment) => void;
  addApartment: (apt: Omit<Apartment, 'id'> & { id?: string }) => void;
  deleteApartment: (id: string) => void;

  addDeposit: (deposit: Omit<Deposit, 'id'>) => void;
  updateDeposit: (deposit: Deposit) => void;
  deleteDeposit: (id: string) => void;
  renewDeposit: (id: string, newMaturityDate: string, newAnnualRate?: number, newPrincipal?: number) => void;

  recordPayment: (paymentData: {
    aptId: string;
    year: number;
    month: number;
    amount: number;
    notes?: string;
    collectedBy?: string;
  }) => SubscriptionPayment;
  togglePaymentStatus: (aptId: string, year: number, month: number) => void;

  addWaterLedgerItem: (item: Omit<WaterLedgerItem, 'id'>) => void;
  updateWaterLedgerItem: (item: WaterLedgerItem) => void;
  deleteWaterLedgerItem: (id: string) => void;
  getWaterAssessment: (year: number, month: number) => WaterMonthlyAssessment;
  updateWaterAssessmentAmounts: (
    year: number,
    month: number,
    billAmount: number,
    maintenanceAmount: number,
    notes?: string
  ) => void;
  toggleWaterPayment: (year: number, month: number, aptId: string) => void;
  recordWaterApartmentPayment: (
    year: number,
    month: number,
    aptId: string,
    amount: number,
    notes?: string
  ) => void;

  addGeneralLedgerItem: (item: Omit<GeneralLedgerItem, 'id'>) => void;
  updateGeneralLedgerItem: (item: GeneralLedgerItem) => void;
  updateGeneralLedgerOpeningBalance: (amount: number) => void;
  deleteGeneralLedgerItem: (id: string) => void;
  syncDepositYieldsToLedger: (clearSuppressed?: boolean) => number;

  // Invoices Register
  addInvoice: (
    invoice: Omit<InvoiceRecord, 'id' | 'createdAt'>,
    options?: { postToLedger?: boolean }
  ) => InvoiceRecord;
  updateInvoice: (invoice: InvoiceRecord) => void;
  deleteInvoice: (id: string) => void;
  markInvoicePaid: (
    id: string,
    paidDate?: string,
    paymentMethod?: InvoiceRecord['paymentMethod'],
    postToLedger?: boolean
  ) => void;
  importInvoicesFromLedgers: () => number;

  // Backup & Reset
  exportDataJSON: () => string;
  importDataJSON: (jsonStr: string) => Promise<boolean>;
  resetToInitialData: () => void;
  loadOfficialExpenses2026: () => void;
}

const BuildingContext = createContext<BuildingContextType | undefined>(undefined);

const STORAGE_KEY = 'omda_building_accounting_v2';

export const BuildingProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Current active date view (default to current year 2026, month March = 3)
  const [selectedYear, setSelectedYear] = useState<number>(2026);
  const [selectedMonth, setSelectedMonth] = useState<number>(3);

  // Server Disk & Supabase Persistence status
  const [syncStatus, setSyncStatus] = useState<ServerSyncStatus>('loading');
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [dbLoading, setDbLoading] = useState<boolean>(true);
  const [isMutating, setIsMutating] = useState<boolean>(false);
  const [dbError, setDbError] = useState<string | null>(null);
  const [supabaseStatus, setSupabaseStatus] = useState<SupabaseConnectionStatus>({
    configured: isClientSupabaseConfigured,
    connected: false,
    tableName: SUPABASE_TABLE,
    mode: isClientSupabaseConfigured ? 'supabase' : 'local_disk',
  });
  const [isInitializedFromServer, setIsInitializedFromServer] = useState<boolean>(false);
  const [serverBackups, setServerBackups] = useState<ServerBackupMeta[]>([]);
  const [externalSyncConfig, setExternalSyncConfig] = useState<ExternalSyncConfig | null>(null);

  const skipNextAutoSaveRef = useRef<boolean>(false);
  const isMutatingRef = useRef<boolean>(false);
  const lastFetchedSavedAtRef = useRef<string | null>(null);

  const clearDbError = () => setDbError(null);

  // Core state with local storage fallback
  const [settings, setSettings] = useState<BuildingSettings>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_settings`);
      return saved ? JSON.parse(saved) : INITIAL_SETTINGS;
    } catch {
      return INITIAL_SETTINGS;
    }
  });

  const [apartments, setApartments] = useState<Apartment[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_apartments`);
      return saved ? JSON.parse(saved) : INITIAL_APARTMENTS;
    } catch {
      return INITIAL_APARTMENTS;
    }
  });

  const [deposits, setDeposits] = useState<Deposit[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_deposits`);
      return saved ? JSON.parse(saved) : INITIAL_DEPOSITS;
    } catch {
      return INITIAL_DEPOSITS;
    }
  });

  const [payments, setPayments] = useState<SubscriptionPayment[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_payments`);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [waterLedger, setWaterLedger] = useState<WaterLedgerItem[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_water_ledger`);
      return saved ? JSON.parse(saved) : INITIAL_WATER_LEDGER;
    } catch {
      return INITIAL_WATER_LEDGER;
    }
  });

  const [waterAssessments, setWaterAssessments] = useState<WaterMonthlyAssessment[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_water_assessments`);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [suppressedDepositYieldIds, setSuppressedDepositYieldIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_suppressed_yields`);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const normalizeGeneralLedger = (items: GeneralLedgerItem[]): GeneralLedgerItem[] =>
    items.map(item => {
      if (item.id === 'gl-open-2026' && item.amount === 81137.92) {
        return {
          ...item,
          amount: 11199,
          title: 'رصيد افتتاحي محول من العام السابق',
          description: 'الرصيد الافتتاحي المحول من عام 2025 لبداية عام 2026',
          balanceAfter: 11199,
        };
      }
      return item;
    });

  const [generalLedger, setGeneralLedger] = useState<GeneralLedgerItem[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_general_ledger`);
      const baseLedger = saved ? normalizeGeneralLedger(JSON.parse(saved)) : INITIAL_GENERAL_LEDGER;
      return reconcileDepositYieldsInLedger(baseLedger, deposits, suppressedDepositYieldIds);
    } catch {
      return reconcileDepositYieldsInLedger(INITIAL_GENERAL_LEDGER, INITIAL_DEPOSITS, []);
    }
  });

  const [invoices, setInvoices] = useState<InvoiceRecord[]>(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_KEY}_invoices`);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const buildCurrentPayload = (overrides?: Partial<BuildingStatePayload>): BuildingStatePayload => ({
    settings: overrides?.settings ?? settings,
    apartments: overrides?.apartments ?? apartments,
    deposits: overrides?.deposits ?? deposits,
    payments: overrides?.payments ?? payments,
    waterLedger: overrides?.waterLedger ?? waterLedger,
    waterAssessments: overrides?.waterAssessments ?? waterAssessments,
    generalLedger: overrides?.generalLedger ?? generalLedger,
    invoices: overrides?.invoices ?? invoices,
    suppressedDepositYieldIds: overrides?.suppressedDepositYieldIds ?? suppressedDepositYieldIds,
  });

  const applyFetchedData = (d: BuildingStatePayload) => {
    skipNextAutoSaveRef.current = true;
    if (d.settings) setSettings(d.settings);
    if (d.apartments && Array.isArray(d.apartments)) setApartments(d.apartments);
    const loadedDeposits: Deposit[] =
      d.deposits && Array.isArray(d.deposits) ? d.deposits : deposits;
    if (d.deposits && Array.isArray(d.deposits)) setDeposits(loadedDeposits);
    if (d.payments && Array.isArray(d.payments)) setPayments(d.payments);
    if (d.waterLedger && Array.isArray(d.waterLedger)) setWaterLedger(d.waterLedger);
    if (d.waterAssessments && Array.isArray(d.waterAssessments)) {
      setWaterAssessments(d.waterAssessments);
    }
    if (d.invoices && Array.isArray(d.invoices)) setInvoices(d.invoices);
    const loadedSuppressed: string[] = Array.isArray(d.suppressedDepositYieldIds)
      ? d.suppressedDepositYieldIds
      : [];
    setSuppressedDepositYieldIds(loadedSuppressed);
    if (d.generalLedger && Array.isArray(d.generalLedger)) {
      const normalized = normalizeGeneralLedger(d.generalLedger);
      setGeneralLedger(
        reconcileDepositYieldsInLedger(normalized, loadedDeposits, loadedSuppressed)
      );
    } else {
      setGeneralLedger(prev =>
        reconcileDepositYieldsInLedger(prev, loadedDeposits, loadedSuppressed)
      );
    }
    const savedAt = d._savedAt || new Date().toISOString();
    lastFetchedSavedAtRef.current = savedAt;
    setLastSavedAt(savedAt);
  };

  // Fetch initial data from primary source (Supabase if configured, otherwise server disk)
  const loadFromPrimaryDatabase = async (): Promise<boolean> => {
    setDbLoading(true);
    setSyncStatus('loading');
    setDbError(null);

    try {
      // 1) Direct client-side @supabase/supabase-js if VITE_SUPABASE_* env vars are set
      if (isClientSupabaseConfigured) {
        try {
          const rows = await fetchRowsFromClientSupabase(SUPABASE_TABLE);
          const mapped = rowsToBuildingPayload(rows as any[]);
          setSupabaseStatus({
            configured: true,
            connected: true,
            tableName: SUPABASE_TABLE,
            mode: 'supabase',
            rowCount: rows.length,
          });
          if (mapped) {
            applyFetchedData(mapped);
          }
          setSyncStatus('synced');
          setDbLoading(false);
          setIsInitializedFromServer(true);
          return true;
        } catch (err: any) {
          const msg = translateSupabaseError(err, 'تعذر جلب البيانات من Supabase');
          setSupabaseStatus({
            configured: true,
            connected: false,
            tableName: SUPABASE_TABLE,
            mode: 'supabase',
          });
          setDbError(msg);
          setSyncStatus('error');
          setDbLoading(false);
          setIsInitializedFromServer(true);
          return false;
        }
      }

      // 2) Check server /api/building-data (automatically routes to Supabase if SUPABASE_URL & SUPABASE_ANON_KEY are configured on server)
      const res = await fetch('/api/building-data');
      const result = await res.json();

      if (!res.ok || !result.success) {
        if (result.supabaseConfigured) {
          setSupabaseStatus({
            configured: true,
            connected: false,
            tableName: result.tableName || SUPABASE_TABLE,
            mode: 'supabase',
          });
          setDbError(
            result.error || 'تعذر الاتصال بقاعدة بيانات Supabase أو قراءة السجلات.'
          );
          setSyncStatus('error');
          setDbLoading(false);
          setIsInitializedFromServer(true);
          return false;
        }
        throw new Error(result.error || 'تعذر تحميل البيانات من الخادم');
      }

      const isServerSupabase = result.source === 'supabase' || Boolean(result.supabaseConfigured);
      setSupabaseStatus({
        configured: isServerSupabase,
        connected: isServerSupabase,
        tableName: result.tableName || SUPABASE_TABLE,
        mode: isServerSupabase ? 'supabase' : 'local_disk',
        rowCount: typeof result.rowCount === 'number' ? result.rowCount : undefined,
      });

      if (result.data) {
        const localSavedAt = !isServerSupabase
          ? localStorage.getItem(`${STORAGE_KEY}_saved_at`)
          : null;
        if (
          !isServerSupabase &&
          localSavedAt &&
          isNewerTimestamp(localSavedAt, result.data._savedAt)
        ) {
          // Server container restarted with an older snapshot; preserve newer local edits and re-upload to server
          const currentPayload = buildCurrentPayload();
          lastFetchedSavedAtRef.current = localSavedAt;
          setLastSavedAt(localSavedAt);
          const postRes = await fetch('/api/building-data', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(currentPayload),
          });
          const resPost = await postRes.json();
          setSyncStatus(resPost.success ? 'synced' : 'error');
        } else {
          applyFetchedData(result.data);
          if (!isServerSupabase && result.data._savedAt) {
            try {
              localStorage.setItem(`${STORAGE_KEY}_saved_at`, result.data._savedAt);
            } catch {
              // ignore storage quota errors
            }
          }
          setSyncStatus('synced');
        }
      } else if (!isServerSupabase) {
        // Initialize server disk on first run when Supabase is not configured
        const initialPayload = buildCurrentPayload();
        const postRes = await fetch('/api/building-data', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(initialPayload),
        });
        const resPost = await postRes.json();
        if (resPost.success) {
          const nowIso = new Date().toISOString();
          lastFetchedSavedAtRef.current = nowIso;
          try {
            localStorage.setItem(`${STORAGE_KEY}_saved_at`, nowIso);
          } catch {
            // ignore
          }
          setSyncStatus('synced');
          setLastSavedAt(nowIso);
        }
      } else {
        setSyncStatus('synced');
      }

      setDbLoading(false);
      setIsInitializedFromServer(true);
      return true;
    } catch (err: any) {
      console.warn('Database load error:', err);
      setDbError(
        err?.message || 'تعذر الاتصال بقاعدة البيانات. يتم عرض البيانات المحفوظة محلياً مؤقتاً.'
      );
      setSyncStatus('error');
      setDbLoading(false);
      setIsInitializedFromServer(true);
      return false;
    }
  };

  useEffect(() => {
    void loadFromPrimaryDatabase();
  }, []);

  const refreshFromDatabase = async (): Promise<boolean> => {
    return loadFromPrimaryDatabase();
  };

  // Quiet background sync so any device/browser automatically sees edits made on other devices
  const isNewerTimestamp = (incoming: string | null | undefined, current: string | null): boolean => {
    if (!incoming) return false;
    if (!current) return true;
    const incomingMs = Date.parse(incoming);
    const currentMs = Date.parse(current);
    if (!isNaN(incomingMs) && !isNaN(currentMs)) {
      return incomingMs > currentMs;
    }
    return incoming !== current;
  };

  const syncFromPrimaryQuietly = async () => {
    if (!isInitializedFromServer || isMutatingRef.current) return;
    try {
      if (isClientSupabaseConfigured) {
        const rows = await fetchRowsFromClientSupabase(SUPABASE_TABLE);
        const mapped = rowsToBuildingPayload(rows as any[]);
        if (mapped && isNewerTimestamp(mapped._savedAt, lastFetchedSavedAtRef.current)) {
          applyFetchedData(mapped);
          setSupabaseStatus({
            configured: true,
            connected: true,
            tableName: SUPABASE_TABLE,
            mode: 'supabase',
            rowCount: rows.length,
          });
          setSyncStatus('synced');
        }
        return;
      }

      const res = await fetch('/api/building-data', { cache: 'no-store' });
      if (!res.ok) return;
      const result = await res.json();
      if (!result.success || !result.data) return;
      const incomingSavedAt = result.data._savedAt || null;
      if (isNewerTimestamp(incomingSavedAt, lastFetchedSavedAtRef.current)) {
        applyFetchedData(result.data);
        const isServerSupabase = result.source === 'supabase' || Boolean(result.supabaseConfigured);
        setSupabaseStatus({
          configured: isServerSupabase,
          connected: isServerSupabase,
          tableName: result.tableName || SUPABASE_TABLE,
          mode: isServerSupabase ? 'supabase' : 'local_disk',
          rowCount: typeof result.rowCount === 'number' ? result.rowCount : undefined,
        });
        setSyncStatus('synced');
      }
    } catch {
      // Ignore silent background polling errors to avoid disrupting active UI
    }
  };

  useEffect(() => {
    if (!isInitializedFromServer) return;

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void syncFromPrimaryQuietly();
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    const pollInterval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncFromPrimaryQuietly();
      }
    }, 15000);

    let realtimeChannel: any = null;
    if (isClientSupabaseConfigured && supabase) {
      realtimeChannel = supabase
        .channel(`sync-${SUPABASE_TABLE}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: SUPABASE_TABLE },
          () => {
            void syncFromPrimaryQuietly();
          }
        )
        .subscribe();
    }

    return () => {
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      clearInterval(pollInterval);
      if (realtimeChannel && supabase) {
        void supabase.removeChannel(realtimeChannel);
      }
    };
  }, [isInitializedFromServer]);

  /**
   * حفظ أو تعديل أو حذف سجل في Supabase أولاً قبل تحديث الواجهة (عند تفعيل Supabase)
   */
  const persistSupabaseMutation = async (params: {
    snapshot: BuildingStatePayload;
    upsertRows?: SupabaseTableRow[];
    deleteRecordId?: string;
    deleteRecordIds?: string[];
  }): Promise<boolean> => {
    if (!supabaseStatus.configured) {
      return true;
    }

    isMutatingRef.current = true;
    setIsMutating(true);
    setSyncStatus('saving');
    setDbError(null);

    const idsToDelete = [
      ...(params.deleteRecordId ? [params.deleteRecordId] : []),
      ...(params.deleteRecordIds || []),
    ].filter(Boolean);
    const hasUpserts = Boolean(params.upsertRows && params.upsertRows.length > 0);

    try {
      if (isClientSupabaseConfigured) {
        for (const recId of idsToDelete) {
          await deleteRowFromClientSupabase(recId, SUPABASE_TABLE);
        }
        const rowsToUpsert: SupabaseTableRow[] = [
          ...(params.upsertRows || []),
          buildSnapshotRow(params.snapshot),
        ];
        await upsertRowsToClientSupabase(rowsToUpsert, SUPABASE_TABLE);
      } else {
        for (let idx = 0; idx < idsToDelete.length; idx++) {
          const recId = idsToDelete[idx];
          const isLastAndNoUpserts = idx === idsToDelete.length - 1 && !hasUpserts;
          const delRes = await fetch(
            `/api/supabase/record/${encodeURIComponent(recId)}`,
            {
              method: 'DELETE',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(isLastAndNoUpserts ? { snapshot: params.snapshot } : {}),
            }
          );
          const delJson = await delRes.json();
          if (!delRes.ok || !delJson.success) {
            throw new Error(delJson.error || 'فشل حذف السجل من Supabase');
          }
        }

        if (hasUpserts || idsToDelete.length === 0) {
          const postRes = await fetch('/api/supabase/record', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              rows: params.upsertRows || [],
              snapshot: params.snapshot,
            }),
          });
          const postJson = await postRes.json();
          if (!postRes.ok || !postJson.success) {
            throw new Error(postJson.error || 'فشل حفظ السجل في Supabase');
          }
        }
      }

      const savedNow = new Date().toISOString();
      lastFetchedSavedAtRef.current = savedNow;
      setSyncStatus('synced');
      setLastSavedAt(savedNow);
      setSupabaseStatus(prev => ({ ...prev, connected: true }));
      isMutatingRef.current = false;
      setIsMutating(false);
      return true;
    } catch (err: any) {
      const msg = isClientSupabaseConfigured
        ? translateSupabaseError(err, 'تعذر تنفيذ العملية في قاعدة بيانات Supabase')
        : err?.message || 'تعذر تنفيذ العملية في قاعدة بيانات Supabase';
      setDbError(msg);
      setSyncStatus('error');
      isMutatingRef.current = false;
      setIsMutating(false);
      return false;
    }
  };

  const seedInitialDataToSupabase = async (): Promise<boolean> => {
    if (!supabaseStatus.configured) return false;
    setIsMutating(true);
    setSyncStatus('saving');
    setDbError(null);
    const fullPayload = buildCurrentPayload();
    try {
      if (isClientSupabaseConfigured) {
        const rows = buildAllSyncRows(fullPayload);
        await upsertRowsToClientSupabase(rows, SUPABASE_TABLE);
        setSupabaseStatus(prev => ({ ...prev, connected: true, rowCount: rows.length }));
      } else {
        const res = await fetch('/api/supabase/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(fullPayload),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.error || 'فشل رفع البيانات إلى Supabase');
        }
        setSupabaseStatus(prev => ({
          ...prev,
          connected: true,
          rowCount: data.syncedRows || prev.rowCount,
        }));
      }
      setSyncStatus('synced');
      setLastSavedAt(new Date().toISOString());
      setIsMutating(false);
      return true;
    } catch (err: any) {
      setDbError(err?.message || 'تعذر مزامنة البيانات مع Supabase');
      setSyncStatus('error');
      setIsMutating(false);
      return false;
    }
  };

  // 2. Debounced Autosave to Server Disk (only when Supabase is not the active primary DB;
  // when Supabase is active, mutations persist directly to Supabase first before UI state updates)
  useEffect(() => {
    if (!supabaseStatus.configured) {
      try {
        localStorage.setItem(`${STORAGE_KEY}_settings`, JSON.stringify(settings));
        localStorage.setItem(`${STORAGE_KEY}_apartments`, JSON.stringify(apartments));
        localStorage.setItem(`${STORAGE_KEY}_deposits`, JSON.stringify(deposits));
        localStorage.setItem(`${STORAGE_KEY}_payments`, JSON.stringify(payments));
        localStorage.setItem(`${STORAGE_KEY}_water_ledger`, JSON.stringify(waterLedger));
        localStorage.setItem(`${STORAGE_KEY}_water_assessments`, JSON.stringify(waterAssessments));
        localStorage.setItem(`${STORAGE_KEY}_general_ledger`, JSON.stringify(generalLedger));
        localStorage.setItem(`${STORAGE_KEY}_invoices`, JSON.stringify(invoices));
        localStorage.setItem(
          `${STORAGE_KEY}_suppressed_yields`,
          JSON.stringify(suppressedDepositYieldIds)
        );
      } catch (e) {
        console.error('Failed to sync to localStorage', e);
      }
    }

    if (!isInitializedFromServer || supabaseStatus.configured) return;
    if (skipNextAutoSaveRef.current) {
      skipNextAutoSaveRef.current = false;
      return;
    }

    const editTimestamp = new Date().toISOString();
    try {
      localStorage.setItem(`${STORAGE_KEY}_saved_at`, editTimestamp);
    } catch {
      // ignore
    }

    setSyncStatus('saving');
    const timer = setTimeout(() => {
      const payload = buildCurrentPayload();

      fetch('/api/building-data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
        body: JSON.stringify(payload),
      })
        .then(r => r.json())
        .then(res => {
          if (res.success) {
            const savedNow = new Date().toISOString();
            lastFetchedSavedAtRef.current = savedNow;
            try {
              localStorage.setItem(`${STORAGE_KEY}_saved_at`, savedNow);
            } catch {
              // ignore
            }
            setSyncStatus('synced');
            setLastSavedAt(savedNow);
          } else {
            setSyncStatus('error');
          }
        })
        .catch(() => {
          setSyncStatus('error');
        });
    }, 150);

    return () => clearTimeout(timer);
  }, [
    isInitializedFromServer,
    supabaseStatus.configured,
    settings,
    apartments,
    deposits,
    payments,
    waterLedger,
    waterAssessments,
    generalLedger,
    invoices,
    suppressedDepositYieldIds,
  ]);

  // Manual immediate save to Supabase or server disk
  const saveToServerNow = async (): Promise<boolean> => {
    if (supabaseStatus.configured) {
      return seedInitialDataToSupabase();
    }
    try {
      setSyncStatus('saving');
      const payload = buildCurrentPayload();
      const res = await fetch('/api/building-data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.success) {
        setSyncStatus('synced');
        setLastSavedAt(new Date().toISOString());
        return true;
      }
      setSyncStatus('error');
      return false;
    } catch {
      setSyncStatus('error');
      return false;
    }
  };

  // Subscriptions Calculation Logic
  const calculateMonthlyDue = (apt: Apartment, year: number, month: number): number => {
    const key = `${year}-${String(month).padStart(2, '0')}`;
    if (apt.customMonthlySubOverride && apt.customMonthlySubOverride[key] !== undefined) {
      return apt.customMonthlySubOverride[key];
    }
    // Fixed subscription apartments (4 apartments: 101, 103, 501, 702) -> 200 EGP
    if (apt.isFixedSubscription) {
      return apt.fixedSubscriptionAmount || settings.fixedFourSubsAmount || 200;
    }
    // For other 17 apartments: Jan & Feb 2026 -> 293.75, from March 2026 -> 150
    if (year === 2026 && (month === 1 || month === 2)) {
      return settings.standardSubsJanFeb || 293.75;
    }
    return settings.standardSubsMarchOnward || 150.00;
  };

  // Get or create payment record for an apartment in a given year/month
  const getPaymentForApt = (aptId: string, year: number, month: number): SubscriptionPayment => {
    const existing = payments.find(p => p.aptId === aptId && p.year === year && p.month === month);
    if (existing) return existing;

    const apt = apartments.find(a => a.id === aptId);
    const dueAmount = apt ? calculateMonthlyDue(apt, year, month) : 150;

    return {
      id: `temp-${aptId}-${year}-${month}`,
      aptId,
      year,
      month,
      dueAmount,
      paidAmount: 0,
      isPaid: false,
    };
  };

  // Deposit Yields per apartment
  const getApartmentMonthlyDepositYield = (aptId: string) => {
    let totalMonthlyYield = 0;
    const breakdown: { depositName: string; amount: number; principal: number }[] = [];

    deposits.forEach(dep => {
      if (dep.status === 'liquidated') return;

      const monthlyDepositTotal = (dep.principal * (dep.annualRate / 100)) / 12;

      if (dep.participantScope === 'specific_resident') {
        if (dep.participantAptIds.includes(aptId)) {
          totalMonthlyYield += monthlyDepositTotal;
          breakdown.push({
            depositName: dep.name,
            amount: monthlyDepositTotal,
            principal: dep.principal,
          });
        }
      } else if (dep.participantScope === 'all') {
        const participantCount = dep.participantAptIds.length > 0 ? dep.participantAptIds.length : apartments.length;
        if (participantCount > 0 && (dep.participantAptIds.includes(aptId) || dep.participantAptIds.length === 0)) {
          const share = monthlyDepositTotal / participantCount;
          totalMonthlyYield += share;
          breakdown.push({
            depositName: dep.name,
            amount: share,
            principal: dep.principal / participantCount,
          });
        }
      } else {
        // Custom scope (e.g. 17 apartments)
        if (dep.participantAptIds.includes(aptId)) {
          const participantCount = dep.participantAptIds.length;
          const share = monthlyDepositTotal / (participantCount || 1);
          totalMonthlyYield += share;
          breakdown.push({
            depositName: dep.name,
            amount: share,
            principal: dep.principal / (participantCount || 1),
          });
        }
      }
    });

    return { totalMonthlyYield, breakdown };
  };

  // Totals
  const totalDepositsPrincipal = deposits
    .filter(d => d.status !== 'liquidated')
    .reduce((sum, d) => sum + d.principal, 0);

  const totalDepositsMonthlyYield = deposits
    .filter(d => d.status !== 'liquidated')
    .reduce((sum, d) => sum + (d.principal * (d.annualRate / 100)) / 12, 0);

  // Water Fund
  const waterTotalIncome = waterLedger
    .filter(i => i.type === 'income')
    .reduce((sum, i) => sum + i.amount, 0);
  const waterTotalExpenses = waterLedger
    .filter(i => i.type === 'expense')
    .reduce((sum, i) => sum + i.amount, 0);
  const waterFundBalance = waterTotalIncome - waterTotalExpenses;

  // General Fund
  const isGeneralOpeningItem = (i: GeneralLedgerItem) =>
    i.id.startsWith('gl-open-') || i.title.includes('رصيد افتتاحي');

  const generalOpeningBalance = +generalLedger
    .filter(i => i.type === 'income' && isGeneralOpeningItem(i))
    .reduce((sum, i) => sum + i.amount, 0)
    .toFixed(2);

  const generalTotalSubscriptionsIncome = +generalLedger
    .filter(i => i.type === 'income' && !isGeneralOpeningItem(i) && i.category === 'subscription')
    .reduce((sum, i) => sum + i.amount, 0)
    .toFixed(2);

  const generalTotalDepositYieldsIncome = +generalLedger
    .filter(i => i.type === 'income' && !isGeneralOpeningItem(i) && i.category === 'deposit_return')
    .reduce((sum, i) => sum + i.amount, 0)
    .toFixed(2);

  const generalOtherIncome = +generalLedger
    .filter(
      i =>
        i.type === 'income' &&
        !isGeneralOpeningItem(i) &&
        i.category !== 'subscription' &&
        i.category !== 'deposit_return'
    )
    .reduce((sum, i) => sum + i.amount, 0)
    .toFixed(2);

  const generalTotalIncome = +generalLedger
    .filter(i => i.type === 'income')
    .reduce((sum, i) => sum + i.amount, 0)
    .toFixed(2);

  const generalTotalExpenses = +generalLedger
    .filter(i => i.type === 'expense')
    .reduce((sum, i) => sum + i.amount, 0)
    .toFixed(2);

  const generalFundBalance = +(generalTotalIncome - generalTotalExpenses).toFixed(2);

  // Urgent alerts for deposits expiring within 30 days or already matured
  const urgentDepositAlerts = deposits
    .filter(d => d.status === 'active')
    .map(d => ({ deposit: d, status: checkDepositMaturity(d.maturityDate) }))
    .filter(item => item.status.isUrgentAlert || item.status.isMatured);

  // Total water shares (e.g., 12 full shares + 0.5 Medhat Ajeeb = 12.5)
  const totalWaterShares = apartments.reduce((sum, a) => sum + (a.waterShare || 0), 0);

  // Actions (when Supabase is configured, each mutation persists to Supabase FIRST before updating UI state)
  const updateSettings = (newSettings: Partial<BuildingSettings>) => {
    const nextSettings = { ...settings, ...newSettings };
    void persistSupabaseMutation({
      snapshot: buildCurrentPayload({ settings: nextSettings }),
    }).then(ok => {
      if (ok) setSettings(nextSettings);
    });
  };

  const updateApartment = (updated: Apartment) => {
    const nextApts = apartments.map(a => (a.id === updated.id ? updated : a));
    void persistSupabaseMutation({
      snapshot: buildCurrentPayload({ apartments: nextApts }),
      upsertRows: [buildIndividualRecordRow('apartment', updated)],
    }).then(ok => {
      if (ok) setApartments(nextApts);
    });
  };

  const addApartment = (newApt: Omit<Apartment, 'id'> & { id?: string }) => {
    const id = newApt.id || newApt.unitNumber || `apt-${Date.now()}`;
    const apt: Apartment = {
      ...newApt,
      id,
      unitNumber: newApt.unitNumber || id,
    };
    const nextApts = [...apartments, apt];
    void persistSupabaseMutation({
      snapshot: buildCurrentPayload({ apartments: nextApts }),
      upsertRows: [buildIndividualRecordRow('apartment', apt)],
    }).then(ok => {
      if (ok) setApartments(nextApts);
    });
  };

  const deleteApartment = (id: string) => {
    const nextApts = apartments.filter(a => a.id !== id);
    const nextDeposits = deposits.map(d => ({
      ...d,
      participantAptIds: d.participantAptIds.filter(aptId => aptId !== id),
    }));
    void persistSupabaseMutation({
      snapshot: buildCurrentPayload({ apartments: nextApts, deposits: nextDeposits }),
      deleteRecordId: `apartment:${id}`,
    }).then(ok => {
      if (ok) {
        setApartments(nextApts);
        setDeposits(nextDeposits);
      }
    });
  };

  const addDeposit = (depositData: Omit<Deposit, 'id'>) => {
    const id = `dep-${Date.now()}`;
    const newDeposit: Deposit = {
      ...depositData,
      id,
      status: 'active',
    };
    const nextDeposits = [...deposits, newDeposit];
    const nextLedger = reconcileDepositYieldsInLedger(
      generalLedger,
      nextDeposits,
      suppressedDepositYieldIds
    );
    void persistSupabaseMutation({
      snapshot: buildCurrentPayload({ deposits: nextDeposits, generalLedger: nextLedger }),
      upsertRows: [buildIndividualRecordRow('deposit', newDeposit)],
    }).then(ok => {
      if (ok) {
        setDeposits(nextDeposits);
        setGeneralLedger(nextLedger);
      }
    });
  };

  const updateDeposit = (updated: Deposit) => {
    const nextDeposits = deposits.map(d => (d.id === updated.id ? updated : d));
    const nextLedger = reconcileDepositYieldsInLedger(
      generalLedger,
      nextDeposits,
      suppressedDepositYieldIds
    );
    void persistSupabaseMutation({
      snapshot: buildCurrentPayload({ deposits: nextDeposits, generalLedger: nextLedger }),
      upsertRows: [buildIndividualRecordRow('deposit', updated)],
    }).then(ok => {
      if (ok) {
        setDeposits(nextDeposits);
        setGeneralLedger(nextLedger);
      }
    });
  };

  const deleteDeposit = (id: string) => {
    const nextDeposits = deposits.filter(d => d.id !== id);
    const nextLedger = reconcileDepositYieldsInLedger(
      generalLedger,
      nextDeposits,
      suppressedDepositYieldIds
    );
    void persistSupabaseMutation({
      snapshot: buildCurrentPayload({ deposits: nextDeposits, generalLedger: nextLedger }),
      deleteRecordId: `deposit:${id}`,
    }).then(ok => {
      if (ok) {
        setDeposits(nextDeposits);
        setGeneralLedger(nextLedger);
      }
    });
  };

  const renewDeposit = (
    id: string,
    newMaturityDate: string,
    newAnnualRate?: number,
    newPrincipal?: number
  ) => {
    let updatedDep: Deposit | null = null;
    const nextDeposits = deposits.map(d => {
      if (d.id !== id) return d;
      const now = new Date().toISOString().split('T')[0];
      const historyItem = {
        renewedAt: now,
        previousMaturityDate: d.maturityDate,
        newMaturityDate,
        newRate: newAnnualRate ?? d.annualRate,
      };
      updatedDep = {
        ...d,
        maturityDate: newMaturityDate,
        annualRate: newAnnualRate !== undefined ? newAnnualRate : d.annualRate,
        principal: newPrincipal !== undefined ? newPrincipal : d.principal,
        status: 'active' as const,
        renewalHistory: [...(d.renewalHistory || []), historyItem],
      };
      return updatedDep;
    });
    const nextLedger = reconcileDepositYieldsInLedger(
      generalLedger,
      nextDeposits,
      suppressedDepositYieldIds
    );
    void persistSupabaseMutation({
      snapshot: buildCurrentPayload({ deposits: nextDeposits, generalLedger: nextLedger }),
      upsertRows: updatedDep ? [buildIndividualRecordRow('deposit', updatedDep)] : [],
    }).then(ok => {
      if (ok) {
        setDeposits(nextDeposits);
        setGeneralLedger(nextLedger);
      }
    });
  };

  const recordPayment = ({
    aptId,
    year,
    month,
    amount,
    notes,
    collectedBy,
  }: {
    aptId: string;
    year: number;
    month: number;
    amount: number;
    notes?: string;
    collectedBy?: string;
  }): SubscriptionPayment => {
    const apt = apartments.find(a => a.id === aptId);
    const due = apt ? calculateMonthlyDue(apt, year, month) : amount;
    const now = new Date().toISOString().split('T')[0];
    const receiptNumber = `REC-${year}${String(month).padStart(2, '0')}-${aptId}`;

    const newPayment: SubscriptionPayment = {
      id: `pay-${aptId}-${year}-${month}`,
      aptId,
      year,
      month,
      dueAmount: due,
      paidAmount: amount,
      isPaid: amount >= due,
      paidDate: now,
      receiptNumber,
      notes: notes || '',
      collectedBy: collectedBy || settings.treasurerName,
    };

    const nextPayments = [
      ...payments.filter(p => !(p.aptId === aptId && p.year === year && p.month === month)),
      newPayment,
    ];
    const ledgerItem: GeneralLedgerItem = {
      id: `gl-${Date.now()}`,
      type: 'income',
      category: 'subscription',
      amount,
      date: now,
      title: `سداد اشتراك ${apt?.residentName || aptId} (شقة ${aptId}) - ${month}/${year}`,
      aptId,
      receiptNumber,
    };
    const nextLedger = [ledgerItem, ...generalLedger];

    void persistSupabaseMutation({
      snapshot: buildCurrentPayload({ payments: nextPayments, generalLedger: nextLedger }),
      upsertRows: [
        buildIndividualRecordRow('payment', newPayment),
        buildIndividualRecordRow('general_ledger', ledgerItem),
      ],
    }).then(ok => {
      if (ok) {
        setPayments(nextPayments);
        setGeneralLedger(nextLedger);
      }
    });

    return newPayment;
  };

  const togglePaymentStatus = (aptId: string, year: number, month: number) => {
    const current = getPaymentForApt(aptId, year, month);
    if (current.isPaid) {
      let updatedRec: SubscriptionPayment | null = null;
      const nextPayments = payments.map(p => {
        if (p.aptId === aptId && p.year === year && p.month === month) {
          updatedRec = { ...p, isPaid: false, paidAmount: 0, paidDate: undefined };
          return updatedRec;
        }
        return p;
      });
      void persistSupabaseMutation({
        snapshot: buildCurrentPayload({ payments: nextPayments }),
        upsertRows: updatedRec ? [buildIndividualRecordRow('payment', updatedRec)] : [],
      }).then(ok => {
        if (ok) setPayments(nextPayments);
      });
    } else {
      recordPayment({
        aptId,
        year,
        month,
        amount: current.dueAmount,
      });
    }
  };

  // Helper: Compute synchronized water assessment for (year, month) from ledger entries
  const computeSyncedAssessmentFromLedger = (
    prevAssessments: WaterMonthlyAssessment[],
    year: number,
    month: number,
    currentLedger: WaterLedgerItem[],
    baseNotes?: string
  ): { nextAssessments: WaterMonthlyAssessment[]; updatedAssessment: WaterMonthlyAssessment } => {
    const key = `wa-${year}-${String(month).padStart(2, '0')}`;
    const activeTotalShares = apartments.reduce((sum, a) => sum + (a.waterShare || 0), 0) || 12.5;

    // Sum bill expenses for this month
    const billSum = currentLedger
      .filter(
        i =>
          i.type === 'expense' &&
          i.category === 'bill' &&
          (i.year === year && i.month === month)
      )
      .reduce((sum, i) => sum + i.amount, 0);

    // Sum maintenance expenses for this month
    const maintSum = currentLedger
      .filter(
        i =>
          i.type === 'expense' &&
          ['motor_repair', 'spare_parts', 'technician'].includes(i.category) &&
          (i.year === year && i.month === month)
      )
      .reduce((sum, i) => sum + i.amount, 0);

    const totalAmount = billSum + maintSum;
    const costPerShare = +(totalAmount / activeTotalShares).toFixed(2);

    const existing = prevAssessments.find(w => w.id === key);
    const paymentsMap: { [aptId: string]: WaterApartmentPayment } = existing
      ? JSON.parse(JSON.stringify(existing.payments))
      : {};

    apartments.forEach(apt => {
      const share = apt.waterShare || 0;
      const due = share > 0 ? +(costPerShare * share).toFixed(2) : 0;

      const aptLedgerPayments = currentLedger.filter(
        i =>
          i.type === 'income' &&
          i.aptId === apt.id &&
          i.year === year &&
          i.month === month
      );
      const totalPaidInLedger = aptLedgerPayments.reduce((sum, p) => sum + p.amount, 0);
      const lastPayment = aptLedgerPayments[0];

      if (paymentsMap[apt.id]) {
        paymentsMap[apt.id].share = share;
        paymentsMap[apt.id].dueAmount = due;
        if (aptLedgerPayments.length > 0) {
          paymentsMap[apt.id].paidAmount = totalPaidInLedger;
          paymentsMap[apt.id].isPaid = totalPaidInLedger >= due && due > 0;
          paymentsMap[apt.id].paidDate = lastPayment?.date || paymentsMap[apt.id].paidDate;
          paymentsMap[apt.id].receiptNumber = lastPayment?.receiptNumber || paymentsMap[apt.id].receiptNumber;
        } else if (!paymentsMap[apt.id].isPaid) {
          paymentsMap[apt.id].dueAmount = due;
        }
      } else {
        paymentsMap[apt.id] = {
          aptId: apt.id,
          share,
          dueAmount: due,
          paidAmount: totalPaidInLedger,
          isPaid: totalPaidInLedger >= due && due > 0,
          paidDate: lastPayment?.date,
          receiptNumber: lastPayment?.receiptNumber,
        };
      }
    });

    const updatedAssessment: WaterMonthlyAssessment = {
      id: key,
      year,
      month,
      billAmount: billSum,
      maintenanceAmount: maintSum,
      totalAmount,
      totalShares: activeTotalShares,
      costPerShare,
      billDate: `${year}-${String(month).padStart(2, '0')}-01`,
      notes: baseNotes || existing?.notes || 'تقسيم فاتورة المياه وصيانة المواتير على الحصص المشتركة',
      payments: paymentsMap,
    };

    const filtered = prevAssessments.filter(w => w.id !== key);
    return {
      nextAssessments: [...filtered, updatedAssessment],
      updatedAssessment,
    };
  };

  const addWaterLedgerItem = (itemData: Omit<WaterLedgerItem, 'id'>) => {
    const id = `wl-${Date.now()}`;
    const itemYear = itemData.year || (itemData.date ? new Date(itemData.date).getFullYear() : selectedYear);
    const itemMonth = itemData.month || (itemData.date ? new Date(itemData.date).getMonth() + 1 : selectedMonth);

    const fullItem: WaterLedgerItem = {
      ...itemData,
      id,
      year: itemYear,
      month: itemMonth,
    };

    const nextLedger = [fullItem, ...waterLedger];
    const shouldSyncAssessment =
      (fullItem.type === 'expense' &&
        (fullItem.category === 'bill' ||
          ['motor_repair', 'spare_parts', 'technician'].includes(fullItem.category))) ||
      (fullItem.type === 'income' && Boolean(fullItem.aptId));

    const synced = shouldSyncAssessment
      ? computeSyncedAssessmentFromLedger(waterAssessments, itemYear, itemMonth, nextLedger)
      : null;

    const upsertRows: SupabaseTableRow[] = [buildIndividualRecordRow('water_ledger', fullItem)];
    if (synced) {
      upsertRows.push(buildIndividualRecordRow('water_assessment', synced.updatedAssessment));
    }

    void persistSupabaseMutation({
      snapshot: buildCurrentPayload({
        waterLedger: nextLedger,
        waterAssessments: synced ? synced.nextAssessments : waterAssessments,
      }),
      upsertRows,
    }).then(ok => {
      if (ok) {
        setWaterLedger(nextLedger);
        if (synced) {
          setWaterAssessments(synced.nextAssessments);
        }
      }
    });
  };

  const updateWaterLedgerItem = (updatedItem: WaterLedgerItem) => {
    const itemYear = updatedItem.year || (updatedItem.date ? new Date(updatedItem.date).getFullYear() : selectedYear);
    const itemMonth = updatedItem.month || (updatedItem.date ? new Date(updatedItem.date).getMonth() + 1 : selectedMonth);
    const nextItem = { ...updatedItem, year: itemYear, month: itemMonth };
    const nextLedger = waterLedger.map(i => (i.id === updatedItem.id ? nextItem : i));
    const synced = computeSyncedAssessmentFromLedger(
      waterAssessments,
      itemYear,
      itemMonth,
      nextLedger
    );

    void persistSupabaseMutation({
      snapshot: buildCurrentPayload({
        waterLedger: nextLedger,
        waterAssessments: synced.nextAssessments,
      }),
      upsertRows: [
        buildIndividualRecordRow('water_ledger', nextItem),
        buildIndividualRecordRow('water_assessment', synced.updatedAssessment),
      ],
    }).then(ok => {
      if (ok) {
        setWaterLedger(nextLedger);
        setWaterAssessments(synced.nextAssessments);
      }
    });
  };

  const deleteWaterLedgerItem = (id: string) => {
    const target = waterLedger.find(i => i.id === id);
    const nextLedger = waterLedger.filter(i => i.id !== id);
    let synced: { nextAssessments: WaterMonthlyAssessment[]; updatedAssessment: WaterMonthlyAssessment } | null = null;
    if (target) {
      const itemYear = target.year || (target.date ? new Date(target.date).getFullYear() : selectedYear);
      const itemMonth = target.month || (target.date ? new Date(target.date).getMonth() + 1 : selectedMonth);
      synced = computeSyncedAssessmentFromLedger(waterAssessments, itemYear, itemMonth, nextLedger);
    }

    void persistSupabaseMutation({
      snapshot: buildCurrentPayload({
        waterLedger: nextLedger,
        waterAssessments: synced ? synced.nextAssessments : waterAssessments,
      }),
      upsertRows: synced ? [buildIndividualRecordRow('water_assessment', synced.updatedAssessment)] : [],
      deleteRecordId: `water_ledger:${id}`,
    }).then(ok => {
      if (ok) {
        setWaterLedger(nextLedger);
        if (synced) {
          setWaterAssessments(synced.nextAssessments);
        }
      }
    });
  };

  const getWaterAssessment = (year: number, month: number): WaterMonthlyAssessment => {
    const key = `wa-${year}-${String(month).padStart(2, '0')}`;
    const existing = waterAssessments.find(w => w.id === key);

    const activeTotalShares = apartments.reduce((sum, a) => sum + (a.waterShare || 0), 0) || 12.5;

    // Check ledger expenses for this month to derive amounts if not yet saved
    const ledgerBill = waterLedger
      .filter(i => i.type === 'expense' && i.category === 'bill' && (i.year === year && i.month === month))
      .reduce((sum, i) => sum + i.amount, 0);

    const ledgerMaint = waterLedger
      .filter(
        i =>
          i.type === 'expense' &&
          ['motor_repair', 'spare_parts', 'technician'].includes(i.category) &&
          (i.year === year && i.month === month)
      )
      .reduce((sum, i) => sum + i.amount, 0);

    if (existing) {
      const updatedPayments = { ...existing.payments };
      apartments.forEach(apt => {
        const share = apt.waterShare || 0;
        if (!updatedPayments[apt.id]) {
          const due = share > 0 ? +(existing.costPerShare * share).toFixed(2) : 0;
          updatedPayments[apt.id] = {
            aptId: apt.id,
            share,
            dueAmount: due,
            paidAmount: 0,
            isPaid: false,
          };
        } else {
          updatedPayments[apt.id].share = share;
          if (!updatedPayments[apt.id].isPaid) {
            updatedPayments[apt.id].dueAmount = share > 0 ? +(existing.costPerShare * share).toFixed(2) : 0;
          }
        }
      });
      return { ...existing, totalShares: activeTotalShares, payments: updatedPayments };
    }

    // Default amounts derived from ledger, or initial presets
    const defaultBill = ledgerBill > 0 ? ledgerBill : (year === 2026 && month === 1 ? 620 : 0);
    const defaultMaint = ledgerMaint > 0 ? ledgerMaint : (year === 2026 && month === 2 ? 450 : 0);
    const totalAmount = defaultBill + defaultMaint;
    const costPerShare = +(totalAmount / activeTotalShares).toFixed(2);

    const initialPayments: { [aptId: string]: WaterApartmentPayment } = {};
    apartments.forEach(apt => {
      const share = apt.waterShare || 0;
      const due = share > 0 ? +(costPerShare * share).toFixed(2) : 0;

      const aptLedgerPayments = waterLedger.filter(
        i => i.type === 'income' && i.aptId === apt.id && i.year === year && i.month === month
      );
      const totalPaid = aptLedgerPayments.reduce((s, p) => s + p.amount, 0);

      initialPayments[apt.id] = {
        aptId: apt.id,
        share,
        dueAmount: due,
        paidAmount: totalPaid,
        isPaid: totalPaid >= due && due > 0,
        paidDate: aptLedgerPayments[0]?.date,
        receiptNumber: aptLedgerPayments[0]?.receiptNumber,
      };
    });

    return {
      id: key,
      year,
      month,
      billAmount: defaultBill,
      maintenanceAmount: defaultMaint,
      totalAmount,
      totalShares: activeTotalShares,
      costPerShare,
      billDate: `${year}-${String(month).padStart(2, '0')}-01`,
      notes: 'تقسيم فواتير مياه القاهرة وصيانة المواتير الشهرية على الشقق المشتركة',
      payments: initialPayments,
    };
  };

  const updateWaterAssessmentAmounts = (
    year: number,
    month: number,
    billAmount: number,
    maintenanceAmount: number,
    notes?: string
  ) => {
    const key = `wa-${year}-${String(month).padStart(2, '0')}`;
    const activeTotalShares = apartments.reduce((sum, a) => sum + (a.waterShare || 0), 0) || 12.5;
    const totalAmount = billAmount + maintenanceAmount;
    const costPerShare = +(totalAmount / activeTotalShares).toFixed(2);
    const monthStr = String(month).padStart(2, '0');
    const billDate = `${year}-${monthStr}-01`;

    // 1. Compute updated waterAssessments
    const existing = waterAssessments.find(w => w.id === key);
    const paymentsMap: { [aptId: string]: WaterApartmentPayment } = existing
      ? JSON.parse(JSON.stringify(existing.payments))
      : {};

    apartments.forEach(apt => {
      const share = apt.waterShare || 0;
      const due = share > 0 ? +(costPerShare * share).toFixed(2) : 0;
      if (paymentsMap[apt.id]) {
        paymentsMap[apt.id].share = share;
        paymentsMap[apt.id].dueAmount = due;
        if (paymentsMap[apt.id].paidAmount > 0) {
          paymentsMap[apt.id].isPaid = paymentsMap[apt.id].paidAmount >= due;
        }
      } else {
        paymentsMap[apt.id] = {
          aptId: apt.id,
          share,
          dueAmount: due,
          paidAmount: 0,
          isPaid: false,
        };
      }
    });

    const updatedAssessment: WaterMonthlyAssessment = {
      id: key,
      year,
      month,
      billAmount,
      maintenanceAmount,
      totalAmount,
      totalShares: activeTotalShares,
      costPerShare,
      billDate,
      notes: notes || existing?.notes || 'تقسيم فاتورة المياه الشهرية وصيانة المواتير على الحصص المشتركة',
      payments: paymentsMap,
    };

    const nextAssessments = [...waterAssessments.filter(w => w.id !== key), updatedAssessment];

    // 2. Compute direct sync into waterLedger
    let nextLedger = [...waterLedger];
    const upsertRows: SupabaseTableRow[] = [
      buildIndividualRecordRow('water_assessment', updatedAssessment),
    ];
    const deleteRecordIds: string[] = [];

    const billIndex = nextLedger.findIndex(
      i =>
        i.type === 'expense' &&
        (i.assessmentId === key || (i.category === 'bill' && i.year === year && i.month === month))
    );

    if (billAmount > 0) {
      const billEntry: WaterLedgerItem = {
        id: billIndex >= 0 ? nextLedger[billIndex].id : `wl-bill-${year}-${monthStr}`,
        type: 'expense',
        category: 'bill',
        amount: billAmount,
        date: billDate,
        title: `فاتورة مياه عمومية - شهر ${month}/${year}`,
        description: notes || `مسجلة تلقائياً من خانة فاتورة المياه لشهر ${month}/${year}`,
        year,
        month,
        assessmentId: key,
        assessmentField: 'bill',
      };

      if (billIndex >= 0) {
        nextLedger[billIndex] = billEntry;
      } else {
        nextLedger = [billEntry, ...nextLedger];
      }
      upsertRows.push(buildIndividualRecordRow('water_ledger', billEntry));
    } else if (billIndex >= 0) {
      const removed = nextLedger[billIndex];
      deleteRecordIds.push(`water_ledger:${removed.id}`);
      nextLedger = nextLedger.filter((_, idx) => idx !== billIndex);
    }

    const maintIndex = nextLedger.findIndex(
      i =>
        i.type === 'expense' &&
        (i.assessmentId === key ||
          (['motor_repair', 'spare_parts', 'technician'].includes(i.category) &&
            i.year === year &&
            i.month === month))
    );

    if (maintenanceAmount > 0) {
      const maintEntry: WaterLedgerItem = {
        id: maintIndex >= 0 ? nextLedger[maintIndex].id : `wl-maint-${year}-${monthStr}`,
        type: 'expense',
        category: 'motor_repair',
        amount: maintenanceAmount,
        date: billDate,
        title: `صيانة دورية للمواتير ومستلزمات - شهر ${month}/${year}`,
        description: notes || `مسجلة تلقائياً من خانة صيانة ومستلزمات المواتير لشهر ${month}/${year}`,
        year,
        month,
        assessmentId: key,
        assessmentField: 'maintenance',
      };

      if (maintIndex >= 0) {
        nextLedger[maintIndex] = maintEntry;
      } else {
        nextLedger = [maintEntry, ...nextLedger];
      }
      upsertRows.push(buildIndividualRecordRow('water_ledger', maintEntry));
    } else if (maintIndex >= 0) {
      const removed = nextLedger[maintIndex];
      deleteRecordIds.push(`water_ledger:${removed.id}`);
      nextLedger = nextLedger.filter((_, idx) => idx !== maintIndex);
    }

    void persistSupabaseMutation({
      snapshot: buildCurrentPayload({
        waterAssessments: nextAssessments,
        waterLedger: nextLedger,
      }),
      upsertRows,
      deleteRecordIds,
    }).then(ok => {
      if (ok) {
        setWaterAssessments(nextAssessments);
        setWaterLedger(nextLedger);
      }
    });
  };

  const toggleWaterPayment = (year: number, month: number, aptId: string) => {
    const assessment = getWaterAssessment(year, month);
    const currentPay = assessment.payments[aptId];
    if (!currentPay) return;

    const apt = apartments.find(a => a.id === aptId);
    const newIsPaid = !currentPay.isPaid;
    const monthStr = String(month).padStart(2, '0');
    const receiptNum = `WREC-${year}${monthStr}-${aptId}`;
    const now = new Date().toISOString().split('T')[0];

    const updatedPayment: WaterApartmentPayment = {
      ...currentPay,
      isPaid: newIsPaid,
      paidAmount: newIsPaid ? currentPay.dueAmount : 0,
      paidDate: newIsPaid ? now : undefined,
      receiptNumber: newIsPaid ? receiptNum : undefined,
    };

    const existingAssessment = waterAssessments.find(w => w.id === assessment.id) || assessment;
    const updatedAssessment: WaterMonthlyAssessment = {
      ...existingAssessment,
      payments: {
        ...existingAssessment.payments,
        [aptId]: updatedPayment,
      },
    };
    const nextAssessments = [
      ...waterAssessments.filter(w => w.id !== assessment.id),
      updatedAssessment,
    ];

    const upsertRows: SupabaseTableRow[] = [
      buildIndividualRecordRow('water_assessment', updatedAssessment),
    ];
    const deleteRecordIds: string[] = [];
    let nextLedger: WaterLedgerItem[];

    if (newIsPaid) {
      const filtered = waterLedger.filter(
        i => !(i.type === 'income' && i.aptId === aptId && i.year === year && i.month === month)
      );
      const newItem: WaterLedgerItem = {
        id: `wl-pay-${aptId}-${year}-${monthStr}`,
        type: 'income',
        category: 'subscription',
        amount: currentPay.dueAmount,
        date: now,
        title: `سداد اشتراك مياه ومواتير - شقة ${apt?.unitNumber || aptId} (${apt?.residentName})`,
        description: `سداد حصة شهر ${month}/${year}`,
        aptId,
        receiptNumber: receiptNum,
        year,
        month,
        assessmentId: assessment.id,
        assessmentField: 'payment',
      };
      nextLedger = [newItem, ...filtered];
      upsertRows.push(buildIndividualRecordRow('water_ledger', newItem));
    } else {
      const removedItems = waterLedger.filter(
        i => i.type === 'income' && i.aptId === aptId && i.year === year && i.month === month
      );
      removedItems.forEach(item => deleteRecordIds.push(`water_ledger:${item.id}`));
      nextLedger = waterLedger.filter(
        i => !(i.type === 'income' && i.aptId === aptId && i.year === year && i.month === month)
      );
    }

    void persistSupabaseMutation({
      snapshot: buildCurrentPayload({
        waterAssessments: nextAssessments,
        waterLedger: nextLedger,
      }),
      upsertRows,
      deleteRecordIds,
    }).then(ok => {
      if (ok) {
        setWaterAssessments(nextAssessments);
        setWaterLedger(nextLedger);
      }
    });
  };

  const recordWaterApartmentPayment = (
    year: number,
    month: number,
    aptId: string,
    amount: number,
    notes?: string
  ) => {
    const assessment = getWaterAssessment(year, month);
    const currentPay = assessment.payments[aptId];
    const apt = apartments.find(a => a.id === aptId);
    const monthStr = String(month).padStart(2, '0');
    const receiptNum = `WREC-${year}${monthStr}-${aptId}`;
    const now = new Date().toISOString().split('T')[0];

    const updatedPayment: WaterApartmentPayment = {
      aptId,
      share: apt?.waterShare || 0,
      dueAmount: currentPay?.dueAmount || amount,
      paidAmount: amount,
      isPaid: amount >= (currentPay?.dueAmount || 0),
      paidDate: now,
      receiptNumber: receiptNum,
      notes,
    };

    const existingAssessment = waterAssessments.find(w => w.id === assessment.id) || assessment;
    const updatedAssessment: WaterMonthlyAssessment = {
      ...existingAssessment,
      payments: {
        ...existingAssessment.payments,
        [aptId]: updatedPayment,
      },
    };
    const nextAssessments = [
      ...waterAssessments.filter(w => w.id !== assessment.id),
      updatedAssessment,
    ];

    const filteredLedger = waterLedger.filter(
      i => !(i.type === 'income' && i.aptId === aptId && i.year === year && i.month === month)
    );
    const newItem: WaterLedgerItem = {
      id: `wl-pay-${aptId}-${year}-${monthStr}`,
      type: 'income',
      category: 'subscription',
      amount,
      date: now,
      title: `سداد اشتراك مياه ومواتير - شقة ${apt?.unitNumber || aptId} (${apt?.residentName})`,
      description: notes || `سداد حصة شهر ${month}/${year}`,
      aptId,
      receiptNumber: receiptNum,
      year,
      month,
      assessmentId: assessment.id,
      assessmentField: 'payment',
    };
    const nextLedger = [newItem, ...filteredLedger];

    void persistSupabaseMutation({
      snapshot: buildCurrentPayload({
        waterAssessments: nextAssessments,
        waterLedger: nextLedger,
      }),
      upsertRows: [
        buildIndividualRecordRow('water_assessment', updatedAssessment),
        buildIndividualRecordRow('water_ledger', newItem),
      ],
    }).then(ok => {
      if (ok) {
        setWaterAssessments(nextAssessments);
        setWaterLedger(nextLedger);
      }
    });
  };

  const addGeneralLedgerItem = (itemData: Omit<GeneralLedgerItem, 'id'>) => {
    const id = `gl-${Date.now()}`;
    const newItem: GeneralLedgerItem = { ...itemData, id };
    const nextLedger = [newItem, ...generalLedger];
    void persistSupabaseMutation({
      snapshot: buildCurrentPayload({ generalLedger: nextLedger }),
      upsertRows: [buildIndividualRecordRow('general_ledger', newItem)],
    }).then(ok => {
      if (ok) setGeneralLedger(nextLedger);
    });
  };

  const updateGeneralLedgerItem = (updatedItem: GeneralLedgerItem) => {
    const normalizedAmount = Number.isFinite(updatedItem.amount)
      ? +Number(updatedItem.amount).toFixed(2)
      : 0;
    const normalizedItem: GeneralLedgerItem = {
      ...updatedItem,
      amount: normalizedAmount,
    };
    const nextLedger = generalLedger.map(i => (i.id === updatedItem.id ? normalizedItem : i));
    void persistSupabaseMutation({
      snapshot: buildCurrentPayload({ generalLedger: nextLedger }),
      upsertRows: [buildIndividualRecordRow('general_ledger', normalizedItem)],
    }).then(ok => {
      if (ok) setGeneralLedger(nextLedger);
    });
  };

  const updateGeneralLedgerOpeningBalance = (amount: number) => {
    const normalizedAmount = Number.isFinite(amount) ? +amount.toFixed(2) : 11199;
    const exists = generalLedger.some(i => i.id === 'gl-open-2026');
    const openingItem: GeneralLedgerItem = {
      id: 'gl-open-2026',
      type: 'income',
      category: 'subscription',
      amount: normalizedAmount,
      date: '2026-01-01',
      title: 'رصيد افتتاحي محول من العام السابق',
      description: 'الرصيد الافتتاحي المحول من عام 2025 لبداية عام 2026',
      balanceAfter: normalizedAmount,
    };
    const nextLedger = exists
      ? generalLedger.map(i => (i.id === 'gl-open-2026' ? { ...i, ...openingItem } : i))
      : [...generalLedger, openingItem];

    void persistSupabaseMutation({
      snapshot: buildCurrentPayload({ generalLedger: nextLedger }),
      upsertRows: [buildIndividualRecordRow('general_ledger', openingItem)],
    }).then(ok => {
      if (ok) setGeneralLedger(nextLedger);
    });
  };

  const deleteGeneralLedgerItem = (id: string) => {
    const nextSuppressed = id.startsWith(DEPOSIT_YIELD_LEDGER_PREFIX)
      ? suppressedDepositYieldIds.includes(id)
        ? suppressedDepositYieldIds
        : [...suppressedDepositYieldIds, id]
      : suppressedDepositYieldIds;
    const nextLedger = generalLedger.filter(i => i.id !== id);
    void persistSupabaseMutation({
      snapshot: buildCurrentPayload({
        generalLedger: nextLedger,
        suppressedDepositYieldIds: nextSuppressed,
      }),
      deleteRecordId: `general_ledger:${id}`,
    }).then(ok => {
      if (ok) {
        if (nextSuppressed !== suppressedDepositYieldIds) {
          setSuppressedDepositYieldIds(nextSuppressed);
        }
        setGeneralLedger(nextLedger);
      }
    });
  };

  const syncDepositYieldsToLedger = (clearSuppressed: boolean = true): number => {
    const effectiveSuppressed = clearSuppressed ? [] : suppressedDepositYieldIds;
    const reconciled = reconcileDepositYieldsInLedger(
      generalLedger,
      deposits,
      effectiveSuppressed
    );
    const yieldRows = reconciled
      .filter(i => i.category === 'deposit_return')
      .map(i => buildIndividualRecordRow('general_ledger', i));
    void persistSupabaseMutation({
      snapshot: buildCurrentPayload({
        generalLedger: reconciled,
        suppressedDepositYieldIds: effectiveSuppressed,
      }),
      upsertRows: yieldRows,
    }).then(ok => {
      if (ok) {
        if (clearSuppressed && suppressedDepositYieldIds.length > 0) {
          setSuppressedDepositYieldIds([]);
        }
        setGeneralLedger(reconciled);
      }
    });
    return reconciled.filter(i => i.category === 'deposit_return').length;
  };

  // Invoices Register Actions
  const mapInvoiceCategoryToGeneral = (
    category: InvoiceRecord['category']
  ): GeneralLedgerItem['category'] => {
    switch (category) {
      case 'electricity':
        return 'stair_electricity';
      case 'elevator':
        return 'elevator';
      case 'cleaning':
        return 'cleaning';
      case 'doorman':
        return 'doorman_salary';
      case 'emergency':
        return 'emergency';
      case 'maintenance':
      case 'spare_parts':
        return 'maintenance';
      default:
        return 'other';
    }
  };

  const mapInvoiceCategoryToWater = (
    category: InvoiceRecord['category']
  ): WaterLedgerItem['category'] => {
    switch (category) {
      case 'water_bill':
        return 'bill';
      case 'spare_parts':
        return 'spare_parts';
      case 'electricity':
        return 'electricity';
      case 'maintenance':
        return 'motor_repair';
      default:
        return 'other';
    }
  };

  const mapGeneralCategoryToInvoice = (
    category: GeneralLedgerItem['category']
  ): InvoiceRecord['category'] => {
    switch (category) {
      case 'stair_electricity':
        return 'electricity';
      case 'elevator':
        return 'elevator';
      case 'cleaning':
        return 'cleaning';
      case 'doorman_salary':
        return 'doorman';
      case 'emergency':
        return 'emergency';
      case 'maintenance':
        return 'maintenance';
      default:
        return 'other';
    }
  };

  const mapWaterCategoryToInvoice = (
    category: WaterLedgerItem['category']
  ): InvoiceRecord['category'] => {
    switch (category) {
      case 'bill':
        return 'water_bill';
      case 'spare_parts':
        return 'spare_parts';
      case 'electricity':
        return 'electricity';
      case 'motor_repair':
      case 'technician':
        return 'maintenance';
      default:
        return 'other';
    }
  };

  const addInvoice = (
    invoiceData: Omit<InvoiceRecord, 'id' | 'createdAt'>,
    options?: { postToLedger?: boolean }
  ): InvoiceRecord => {
    const id = `inv-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const normalizedAmount = Number.isFinite(invoiceData.amount)
      ? +Number(invoiceData.amount).toFixed(2)
      : 0;
    let linkedLedgerId = invoiceData.linkedLedgerId;
    let newGeneralItem: GeneralLedgerItem | null = null;
    let newWaterItem: WaterLedgerItem | null = null;

    if (options?.postToLedger && invoiceData.status === 'paid' && !linkedLedgerId) {
      const ledgerDate = invoiceData.paidDate || invoiceData.invoiceDate;
      const descText = [
        invoiceData.vendorName ? `الجهة: ${invoiceData.vendorName}` : '',
        invoiceData.notes || '',
      ]
        .filter(Boolean)
        .join(' · ');

      if (invoiceData.fundType === 'general') {
        const glId = `gl-${Date.now()}`;
        linkedLedgerId = glId;
        newGeneralItem = {
          id: glId,
          type: 'expense',
          category: mapInvoiceCategoryToGeneral(invoiceData.category),
          amount: normalizedAmount,
          date: ledgerDate,
          title: invoiceData.title,
          description: descText || `مسدد بموجب فاتورة رقم ${invoiceData.invoiceNumber}`,
          receiptNumber: invoiceData.invoiceNumber,
        };
      } else if (invoiceData.fundType === 'water') {
        const wlId = `wl-${Date.now()}`;
        linkedLedgerId = wlId;
        const parsedDate = ledgerDate ? new Date(ledgerDate) : new Date();
        newWaterItem = {
          id: wlId,
          type: 'expense',
          category: mapInvoiceCategoryToWater(invoiceData.category),
          amount: normalizedAmount,
          date: ledgerDate,
          title: invoiceData.title,
          description: descText || `مسدد بموجب فاتورة رقم ${invoiceData.invoiceNumber}`,
          receiptNumber: invoiceData.invoiceNumber,
          year: !isNaN(parsedDate.getFullYear()) ? parsedDate.getFullYear() : selectedYear,
          month: !isNaN(parsedDate.getMonth()) ? parsedDate.getMonth() + 1 : selectedMonth,
        };
      }
    }

    const created: InvoiceRecord = {
      ...invoiceData,
      amount: normalizedAmount,
      linkedLedgerId,
      id,
      createdAt: new Date().toISOString(),
    };

    const nextInvoices = [created, ...invoices];
    const nextGeneral = newGeneralItem ? [newGeneralItem, ...generalLedger] : generalLedger;
    const nextWater = newWaterItem ? [newWaterItem, ...waterLedger] : waterLedger;
    const upsertRows: SupabaseTableRow[] = [buildIndividualRecordRow('invoice', created)];
    if (newGeneralItem) upsertRows.push(buildIndividualRecordRow('general_ledger', newGeneralItem));
    if (newWaterItem) upsertRows.push(buildIndividualRecordRow('water_ledger', newWaterItem));

    void persistSupabaseMutation({
      snapshot: buildCurrentPayload({
        invoices: nextInvoices,
        generalLedger: nextGeneral,
        waterLedger: nextWater,
      }),
      upsertRows,
    }).then(ok => {
      if (ok) {
        if (newGeneralItem) setGeneralLedger(nextGeneral);
        if (newWaterItem) setWaterLedger(nextWater);
        setInvoices(nextInvoices);
      }
    });

    return created;
  };

  const updateInvoice = (updatedInvoice: InvoiceRecord) => {
    const normalizedAmount = Number.isFinite(updatedInvoice.amount)
      ? +Number(updatedInvoice.amount).toFixed(2)
      : 0;
    const normalizedInv: InvoiceRecord = {
      ...updatedInvoice,
      amount: normalizedAmount,
    };
    const nextInvoices = invoices.map(inv =>
      inv.id === updatedInvoice.id ? normalizedInv : inv
    );

    void persistSupabaseMutation({
      snapshot: buildCurrentPayload({ invoices: nextInvoices }),
      upsertRows: [buildIndividualRecordRow('invoice', normalizedInv)],
    }).then(ok => {
      if (ok) setInvoices(nextInvoices);
    });
  };

  const deleteInvoice = (id: string) => {
    const nextInvoices = invoices.filter(inv => inv.id !== id);
    void persistSupabaseMutation({
      snapshot: buildCurrentPayload({ invoices: nextInvoices }),
      deleteRecordId: `invoice:${id}`,
    }).then(ok => {
      if (ok) setInvoices(nextInvoices);
    });
  };

  const markInvoicePaid = (
    id: string,
    paidDate?: string,
    paymentMethod?: InvoiceRecord['paymentMethod'],
    postToLedger?: boolean
  ) => {
    const target = invoices.find(inv => inv.id === id);
    if (!target) return;
    const effectivePaidDate = paidDate || new Date().toISOString().split('T')[0];
    let linkedLedgerId = target.linkedLedgerId;
    let newGeneralItem: GeneralLedgerItem | null = null;
    let newWaterItem: WaterLedgerItem | null = null;

    if (postToLedger && !linkedLedgerId) {
      const descText = [
        target.vendorName ? `الجهة: ${target.vendorName}` : '',
        target.notes || '',
      ]
        .filter(Boolean)
        .join(' · ');

      if (target.fundType === 'general') {
        const glId = `gl-${Date.now()}`;
        linkedLedgerId = glId;
        newGeneralItem = {
          id: glId,
          type: 'expense',
          category: mapInvoiceCategoryToGeneral(target.category),
          amount: target.amount,
          date: effectivePaidDate,
          title: target.title,
          description: descText || `سداد فاتورة رقم ${target.invoiceNumber}`,
          receiptNumber: target.invoiceNumber,
        };
      } else if (target.fundType === 'water') {
        const wlId = `wl-${Date.now()}`;
        linkedLedgerId = wlId;
        const parsedDate = new Date(effectivePaidDate);
        newWaterItem = {
          id: wlId,
          type: 'expense',
          category: mapInvoiceCategoryToWater(target.category),
          amount: target.amount,
          date: effectivePaidDate,
          title: target.title,
          description: descText || `سداد فاتورة رقم ${target.invoiceNumber}`,
          receiptNumber: target.invoiceNumber,
          year: !isNaN(parsedDate.getFullYear()) ? parsedDate.getFullYear() : selectedYear,
          month: !isNaN(parsedDate.getMonth()) ? parsedDate.getMonth() + 1 : selectedMonth,
        };
      }
    }

    const updatedInv: InvoiceRecord = {
      ...target,
      status: 'paid',
      paidDate: effectivePaidDate,
      paymentMethod: paymentMethod || target.paymentMethod || 'cash',
      linkedLedgerId,
    };
    const nextInvoices = invoices.map(inv => (inv.id === id ? updatedInv : inv));
    const nextGeneral = newGeneralItem ? [newGeneralItem, ...generalLedger] : generalLedger;
    const nextWater = newWaterItem ? [newWaterItem, ...waterLedger] : waterLedger;
    const upsertRows: SupabaseTableRow[] = [buildIndividualRecordRow('invoice', updatedInv)];
    if (newGeneralItem) upsertRows.push(buildIndividualRecordRow('general_ledger', newGeneralItem));
    if (newWaterItem) upsertRows.push(buildIndividualRecordRow('water_ledger', newWaterItem));

    void persistSupabaseMutation({
      snapshot: buildCurrentPayload({
        invoices: nextInvoices,
        generalLedger: nextGeneral,
        waterLedger: nextWater,
      }),
      upsertRows,
    }).then(ok => {
      if (ok) {
        if (newGeneralItem) setGeneralLedger(nextGeneral);
        if (newWaterItem) setWaterLedger(nextWater);
        setInvoices(nextInvoices);
      }
    });
  };

  const importInvoicesFromLedgers = (): number => {
    const existingLinkedIds = new Set(
      invoices.map(i => i.linkedLedgerId).filter((v): v is string => Boolean(v))
    );
    const toAdd: InvoiceRecord[] = [];
    let seq = invoices.length + 1;

    generalLedger
      .filter(g => g.type === 'expense' && !existingLinkedIds.has(g.id))
      .forEach(g => {
        const yearPart = (g.date || '2026').slice(0, 4);
        toAdd.push({
          id: `inv-gl-${g.id}`,
          invoiceNumber: g.receiptNumber?.trim() || `INV-${yearPart}-${String(seq++).padStart(3, '0')}`,
          title: g.title,
          vendorName: g.category === 'doorman_salary' ? 'مدحت (حارس العمارة)' : 'مورد / جهة صرف',
          category: mapGeneralCategoryToInvoice(g.category),
          fundType: 'general',
          amount: +Number(g.amount || 0).toFixed(2),
          invoiceDate: g.date,
          status: 'paid',
          paidDate: g.date,
          paymentMethod: 'cash',
          linkedLedgerId: g.id,
          notes: g.description || 'مستورد من مصروفات الصندوق العام',
          createdAt: new Date().toISOString(),
        });
      });

    waterLedger
      .filter(w => w.type === 'expense' && !existingLinkedIds.has(w.id))
      .forEach(w => {
        const yearPart = (w.date || '2026').slice(0, 4);
        toAdd.push({
          id: `inv-wl-${w.id}`,
          invoiceNumber: w.receiptNumber?.trim() || `WINV-${yearPart}-${String(seq++).padStart(3, '0')}`,
          title: w.title,
          vendorName: w.category === 'bill' ? 'شركة مياه الشرب' : 'فني / صيانة مواتير',
          category: mapWaterCategoryToInvoice(w.category),
          fundType: 'water',
          amount: +Number(w.amount || 0).toFixed(2),
          invoiceDate: w.date,
          status: 'paid',
          paidDate: w.date,
          paymentMethod: 'cash',
          linkedLedgerId: w.id,
          notes: w.description || 'مستورد من مصروفات صندوق المياه والمواتير',
          createdAt: new Date().toISOString(),
        });
      });

    if (toAdd.length > 0) {
      const nextInvoices = [...toAdd, ...invoices].sort((a, b) =>
        (b.invoiceDate || '').localeCompare(a.invoiceDate || '')
      );
      const upsertRows = toAdd.map(inv => buildIndividualRecordRow('invoice', inv));
      void persistSupabaseMutation({
        snapshot: buildCurrentPayload({ invoices: nextInvoices }),
        upsertRows,
      }).then(ok => {
        if (ok) {
          setInvoices(nextInvoices);
        }
      });
    }
    return toAdd.length;
  };

  // 3. Cumulative Water Indebtedness & Settlement Logic
  const getRecordedWaterMonths = (): { year: number; month: number }[] => {
    const monthsMap = new Map<string, { year: number; month: number }>();

    // Standard base months (Jan, Feb, March 2026)
    [
      { year: 2026, month: 1 },
      { year: 2026, month: 2 },
      { year: 2026, month: 3 },
    ].forEach(m => monthsMap.set(`${m.year}-${m.month}`, m));

    // From waterAssessments
    waterAssessments.forEach(wa => {
      monthsMap.set(`${wa.year}-${wa.month}`, { year: wa.year, month: wa.month });
    });

    // From waterLedger
    waterLedger.forEach(wl => {
      if (wl.year && wl.month) {
        monthsMap.set(`${wl.year}-${wl.month}`, { year: wl.year, month: wl.month });
      } else if (wl.date) {
        const d = new Date(wl.date);
        if (!isNaN(d.getFullYear())) {
          monthsMap.set(`${d.getFullYear()}-${d.getMonth() + 1}`, {
            year: d.getFullYear(),
            month: d.getMonth() + 1,
          });
        }
      }
    });

    return Array.from(monthsMap.values()).sort((a, b) => {
      if (a.year !== b.year) return a.year - b.year;
      return a.month - b.month;
    });
  };

  const getCumulativeWaterDebtReport = (): CumulativeWaterDebtReportItem[] => {
    const recordedMonths = getRecordedWaterMonths();

    // Fetch assessment object for each month
    const assessmentsByMonth = recordedMonths.map(m => ({
      ...m,
      assessment: getWaterAssessment(m.year, m.month),
    }));

    return apartments.map(apt => {
      const share = apt.waterShare || 0;
      const isParticipating = share > 0;

      const monthsBreakdown = assessmentsByMonth.map(({ year, month, assessment }) => {
        const costPerShare = assessment.costPerShare || 0;
        const dueAmount = isParticipating ? +(costPerShare * share).toFixed(2) : 0;

        const payRecord = assessment.payments ? assessment.payments[apt.id] : undefined;
        let paidAmount = 0;
        let isPaid = false;
        let paidDate = payRecord?.paidDate;
        let receiptNumber = payRecord?.receiptNumber;
        let notes = payRecord?.notes;

        if (payRecord) {
          paidAmount = payRecord.paidAmount || (payRecord.isPaid ? dueAmount : 0);
          isPaid = payRecord.isPaid || (dueAmount > 0 && paidAmount >= dueAmount);
        }

        // Also check any direct ledger items for this apartment in this month
        const ledgerMatches = waterLedger.filter(
          l => l.type === 'income' && l.aptId === apt.id && l.year === year && l.month === month
        );
        if (ledgerMatches.length > 0) {
          const ledgerPaid = ledgerMatches.reduce((s, l) => s + l.amount, 0);
          if (ledgerPaid > paidAmount) {
            paidAmount = ledgerPaid;
            isPaid = paidAmount >= dueAmount;
            paidDate = ledgerMatches[0].date;
            receiptNumber = ledgerMatches[0].receiptNumber;
          }
        }

        const remainingDue = Math.max(0, +(dueAmount - paidAmount).toFixed(2));

        return {
          year,
          month,
          monthLabel: `${getArabicMonthName(month)} ${year}`,
          billAmount: assessment.billAmount,
          maintenanceAmount: assessment.maintenanceAmount,
          totalMonthExpenses: assessment.totalAmount,
          costPerShare,
          share,
          dueAmount,
          paidAmount,
          remainingDue,
          isPaid: isParticipating ? (remainingDue <= 0.01 && dueAmount > 0) : true,
          paidDate,
          receiptNumber,
          notes,
        };
      });

      const totalDueToDate = monthsBreakdown.reduce((s, m) => s + m.dueAmount, 0);
      const totalPaidToDate = monthsBreakdown.reduce((s, m) => s + m.paidAmount, 0);
      const netDebtToDate = Math.max(0, +(totalDueToDate - totalPaidToDate).toFixed(2));
      const excessCredit = Math.max(0, +(totalPaidToDate - totalDueToDate).toFixed(2));

      const unpaidMonths = monthsBreakdown.filter(m => m.dueAmount > 0 && m.remainingDue > 0.01);
      const paidMonths = monthsBreakdown.filter(m => m.dueAmount > 0 && m.remainingDue <= 0.01);

      return {
        aptId: apt.id,
        unitNumber: apt.unitNumber,
        residentName: apt.residentName,
        floorName: apt.floorName,
        waterShare: share,
        isParticipating,
        totalDueToDate: +totalDueToDate.toFixed(2),
        totalPaidToDate: +totalPaidToDate.toFixed(2),
        netDebtToDate,
        excessCredit,
        unpaidMonthsCount: unpaidMonths.length,
        paidMonthsCount: paidMonths.length,
        unpaidMonthsLabels: unpaidMonths.map(
          u => `${u.monthLabel} (${u.remainingDue.toFixed(2)} ج)`
        ),
        monthsBreakdown,
      };
    });
  };

  const recordCumulativeWaterPayment = (
    aptId: string,
    amount: number,
    notes?: string,
    customDate?: string
  ) => {
    const apt = apartments.find(a => a.id === aptId);
    if (!apt || (apt.waterShare || 0) <= 0 || amount <= 0) return;

    const report = getCumulativeWaterDebtReport().find(r => r.aptId === aptId);
    if (!report) return;

    const paymentDate = customDate || new Date().toISOString().split('T')[0];
    const receiptNumber = `WCUM-${Date.now().toString().slice(-6)}-${apt.unitNumber}`;

    let remainingToAllocate = amount;
    const unpaidMonths = report.monthsBreakdown.filter(m => m.dueAmount > 0 && m.remainingDue > 0.01);

    let nextAssessments = [...waterAssessments];
    let nextLedger = [...waterLedger];
    const upsertRows: SupabaseTableRow[] = [];

    if (unpaidMonths.length > 0) {
      unpaidMonths.forEach(m => {
        if (remainingToAllocate <= 0) return;
        const toPayThisMonth = Math.min(remainingToAllocate, m.remainingDue);
        const newTotalPaid = +(m.paidAmount + toPayThisMonth).toFixed(2);
        const monthStr = String(m.month).padStart(2, '0');
        const monthReceipt = `WREC-${m.year}${monthStr}-${aptId}`;
        const assessment = nextAssessments.find(w => w.id === `wa-${m.year}-${monthStr}`) || getWaterAssessment(m.year, m.month);
        const currentPay = assessment.payments[aptId];

        const updatedPayment: WaterApartmentPayment = {
          aptId,
          share: apt.waterShare || 0,
          dueAmount: currentPay?.dueAmount || newTotalPaid,
          paidAmount: newTotalPaid,
          isPaid: newTotalPaid >= (currentPay?.dueAmount || 0),
          paidDate: paymentDate,
          receiptNumber: monthReceipt,
          notes: notes || `سداد مجمع لمديونية المياه حتى تاريخه`,
        };

        const updatedAssessment: WaterMonthlyAssessment = {
          ...assessment,
          payments: {
            ...assessment.payments,
            [aptId]: updatedPayment,
          },
        };
        nextAssessments = [
          ...nextAssessments.filter(w => w.id !== assessment.id),
          updatedAssessment,
        ];
        upsertRows.push(buildIndividualRecordRow('water_assessment', updatedAssessment));

        nextLedger = nextLedger.filter(
          i => !(i.type === 'income' && i.aptId === aptId && i.year === m.year && i.month === m.month)
        );
        const newLedgerItem: WaterLedgerItem = {
          id: `wl-pay-${aptId}-${m.year}-${monthStr}`,
          type: 'income',
          category: 'subscription',
          amount: newTotalPaid,
          date: paymentDate,
          title: `سداد اشتراك مياه ومواتير - شقة ${apt.unitNumber} (${apt.residentName})`,
          description: notes || `سداد مجمع لمديونية المياه حتى تاريخه`,
          aptId,
          receiptNumber: monthReceipt,
          year: m.year,
          month: m.month,
          assessmentId: assessment.id,
          assessmentField: 'payment',
        };
        nextLedger = [newLedgerItem, ...nextLedger];
        upsertRows.push(buildIndividualRecordRow('water_ledger', newLedgerItem));

        remainingToAllocate = +(remainingToAllocate - toPayThisMonth).toFixed(2);
      });
    }

    if (remainingToAllocate > 0) {
      const creditItem: WaterLedgerItem = {
        id: `wl-${Date.now()}`,
        type: 'income',
        category: 'subscription',
        amount: remainingToAllocate,
        date: paymentDate,
        aptId,
        receiptNumber,
        title: `رصيد دائن / سداد مقدم مياه - شقة ${apt.unitNumber} (${apt.residentName})`,
        description: notes || `مبلغ إضافي مسدد مقدماً لصندوق المياه والمواتير`,
        year: selectedYear,
        month: selectedMonth,
      };
      nextLedger = [creditItem, ...nextLedger];
      upsertRows.push(buildIndividualRecordRow('water_ledger', creditItem));
    }

    void persistSupabaseMutation({
      snapshot: buildCurrentPayload({
        waterAssessments: nextAssessments,
        waterLedger: nextLedger,
      }),
      upsertRows,
    }).then(ok => {
      if (ok) {
        setWaterAssessments(nextAssessments);
        setWaterLedger(nextLedger);
      }
    });
  };

  const refreshServerBackups = async (): Promise<void> => {
    try {
      const res = await fetch('/api/backups');
      const data = await res.json();
      if (data.success && Array.isArray(data.backups)) {
        setServerBackups(data.backups);
      }
    } catch {
      // Ignore if offline
    }
  };

  useEffect(() => {
    if (isInitializedFromServer) {
      refreshServerBackups();
    }
  }, [isInitializedFromServer]);

  const createServerBackup = async (label?: string): Promise<boolean> => {
    try {
      const currentPayload = {
        settings,
        apartments,
        deposits,
        payments,
        waterLedger,
        waterAssessments,
        generalLedger,
        invoices,
        suppressedDepositYieldIds,
      };
      const res = await fetch('/api/backups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reason: 'manual',
          label: label || `نسخة احتياطية يدوية`,
          data: currentPayload,
        }),
      });
      const result = await res.json();
      if (result.success) {
        await refreshServerBackups();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const applyLoadedPayload = (d: any) => {
    if (d.settings) setSettings(d.settings);
    if (d.apartments && Array.isArray(d.apartments)) setApartments(d.apartments);
    const nextDeposits: Deposit[] = Array.isArray(d.deposits) ? d.deposits : deposits;
    if (Array.isArray(d.deposits)) setDeposits(nextDeposits);
    if (Array.isArray(d.payments)) setPayments(d.payments);
    if (Array.isArray(d.waterLedger)) setWaterLedger(d.waterLedger);
    if (Array.isArray(d.waterAssessments)) setWaterAssessments(d.waterAssessments);
    if (Array.isArray(d.invoices)) setInvoices(d.invoices);
    const nextSuppressed: string[] = Array.isArray(d.suppressedDepositYieldIds)
      ? d.suppressedDepositYieldIds
      : [];
    setSuppressedDepositYieldIds(nextSuppressed);
    if (Array.isArray(d.generalLedger)) {
      setGeneralLedger(
        reconcileDepositYieldsInLedger(
          normalizeGeneralLedger(d.generalLedger),
          nextDeposits,
          nextSuppressed
        )
      );
    }
  };

  const restoreServerBackup = async (id: string): Promise<boolean> => {
    try {
      const res = await fetch(`/api/backups/${encodeURIComponent(id)}/restore`, {
        method: 'POST',
      });
      const result = await res.json();
      if (result.success && result.data) {
        applyLoadedPayload(result.data);
        setSyncStatus('synced');
        setLastSavedAt(result.data._savedAt || new Date().toISOString());
        await refreshServerBackups();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const deleteServerBackup = async (id: string): Promise<boolean> => {
    try {
      const res = await fetch(`/api/backups/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const result = await res.json();
      if (result.success) {
        await refreshServerBackups();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const inspectBackupJSON = (jsonStr: string): BackupPreviewInfo => {
    try {
      const data = JSON.parse(jsonStr);
      if (!data || !Array.isArray(data.apartments)) {
        return { valid: false };
      }
      return {
        valid: true,
        exportedAt: data.exportedAt || data._savedAt,
        buildingName: data.settings?.buildingName,
        counts: {
          apartments: data.apartments.length,
          deposits: Array.isArray(data.deposits) ? data.deposits.length : 0,
          payments: Array.isArray(data.payments) ? data.payments.length : 0,
          waterLedger: Array.isArray(data.waterLedger) ? data.waterLedger.length : 0,
          waterAssessments: Array.isArray(data.waterAssessments) ? data.waterAssessments.length : 0,
          generalLedger: Array.isArray(data.generalLedger) ? data.generalLedger.length : 0,
          invoices: Array.isArray(data.invoices) ? data.invoices.length : 0,
        },
      };
    } catch {
      return { valid: false };
    }
  };

  const exportDataJSON = (): string => {
    const fullBackup = {
      version: 2,
      exportedAt: new Date().toISOString(),
      buildingName: settings.buildingName,
      counts: {
        apartments: apartments.length,
        deposits: deposits.length,
        payments: payments.length,
        waterLedger: waterLedger.length,
        waterAssessments: waterAssessments.length,
        generalLedger: generalLedger.length,
        invoices: invoices.length,
      },
      settings,
      apartments,
      deposits,
      payments,
      waterLedger,
      waterAssessments,
      generalLedger,
      invoices,
      suppressedDepositYieldIds,
    };
    return JSON.stringify(fullBackup, null, 2);
  };

  const importDataJSON = async (jsonStr: string): Promise<boolean> => {
    try {
      const data = JSON.parse(jsonStr);
      if (data && data.apartments && Array.isArray(data.apartments)) {
        // Save a safety snapshot of current data before overwriting
        try {
          await fetch('/api/backups', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              reason: 'pre-restore',
              label: 'نسخة أمان تلقائية قبل الاستعادة من ملف',
              data: {
                settings,
                apartments,
                deposits,
                payments,
                waterLedger,
                waterAssessments,
                generalLedger,
                invoices,
                suppressedDepositYieldIds,
              },
            }),
          });
        } catch {
          // Continue restore even if safety snapshot fails offline
        }

        const nextDeposits: Deposit[] = Array.isArray(data.deposits) ? data.deposits : deposits;
        const nextSuppressed: string[] = Array.isArray(data.suppressedDepositYieldIds)
          ? data.suppressedDepositYieldIds
          : [];
        const nextGeneralLedger = Array.isArray(data.generalLedger)
          ? reconcileDepositYieldsInLedger(
              normalizeGeneralLedger(data.generalLedger),
              nextDeposits,
              nextSuppressed
            )
          : generalLedger;

        const nextPayload: BuildingStatePayload = {
          settings: data.settings || settings,
          apartments: data.apartments,
          deposits: nextDeposits,
          payments: Array.isArray(data.payments) ? data.payments : payments,
          waterLedger: Array.isArray(data.waterLedger) ? data.waterLedger : waterLedger,
          waterAssessments: Array.isArray(data.waterAssessments)
            ? data.waterAssessments
            : waterAssessments,
          generalLedger: nextGeneralLedger,
          invoices: Array.isArray(data.invoices) ? data.invoices : invoices,
          suppressedDepositYieldIds: nextSuppressed,
        };

        if (supabaseStatus.configured) {
          try {
            setIsMutating(true);
            setSyncStatus('saving');
            setDbError(null);
            if (isClientSupabaseConfigured) {
              const rows = buildAllSyncRows(nextPayload);
              await upsertRowsToClientSupabase(rows, SUPABASE_TABLE);
            } else {
              const syncRes = await fetch('/api/supabase/sync', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(nextPayload),
              });
              const syncJson = await syncRes.json();
              if (!syncRes.ok || !syncJson.success) {
                throw new Error(syncJson.error || 'فشل حفظ النسخة المستعادة في Supabase');
              }
            }
            applyLoadedPayload(data);
            setSyncStatus('synced');
            setLastSavedAt(new Date().toISOString());
            setIsMutating(false);
            await refreshServerBackups();
            return true;
          } catch (err: any) {
            const msg = isClientSupabaseConfigured
              ? translateSupabaseError(err, 'تعذر حفظ النسخة المستعادة في Supabase')
              : err?.message || 'تعذر حفظ النسخة المستعادة في Supabase';
            setDbError(msg);
            setSyncStatus('error');
            setIsMutating(false);
            return false;
          }
        }

        applyLoadedPayload(data);

        // Immediately persist restored state to server disk
        try {
          setSyncStatus('saving');
          const res = await fetch('/api/building-data', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(nextPayload),
          });
          const saveResult = await res.json();
          if (saveResult.success) {
            setSyncStatus('synced');
            setLastSavedAt(new Date().toISOString());
          }
          await refreshServerBackups();
        } catch {
          // autosave will retry
        }
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const resetToInitialData = () => {
    const initialGeneral = reconcileDepositYieldsInLedger(
      INITIAL_GENERAL_LEDGER,
      INITIAL_DEPOSITS,
      []
    );
    const resetPayload: BuildingStatePayload = {
      settings: INITIAL_SETTINGS,
      apartments: INITIAL_APARTMENTS,
      deposits: INITIAL_DEPOSITS,
      payments: [],
      waterLedger: INITIAL_WATER_LEDGER,
      waterAssessments: [],
      generalLedger: initialGeneral,
      invoices: [],
      suppressedDepositYieldIds: [],
    };

    if (supabaseStatus.configured) {
      const rows = buildAllSyncRows(resetPayload);
      void persistSupabaseMutation({
        snapshot: resetPayload,
        upsertRows: rows,
      }).then(ok => {
        if (ok) {
          setSettings(INITIAL_SETTINGS);
          setApartments(INITIAL_APARTMENTS);
          setDeposits(INITIAL_DEPOSITS);
          setPayments([]);
          setWaterLedger(INITIAL_WATER_LEDGER);
          setWaterAssessments([]);
          setInvoices([]);
          setSuppressedDepositYieldIds([]);
          setGeneralLedger(initialGeneral);
          localStorage.clear();
        }
      });
      return;
    }

    setSettings(INITIAL_SETTINGS);
    setApartments(INITIAL_APARTMENTS);
    setDeposits(INITIAL_DEPOSITS);
    setPayments([]);
    setWaterLedger(INITIAL_WATER_LEDGER);
    setWaterAssessments([]);
    setInvoices([]);
    setSuppressedDepositYieldIds([]);
    setGeneralLedger(initialGeneral);
    localStorage.clear();
    fetch('/api/reset-data', { method: 'POST' })
      .then(() => refreshServerBackups())
      .catch(() => {});
  };

  const loadOfficialExpenses2026 = () => {
    const userEntries = generalLedger.filter(
      i => i.id !== 'gl-open-2026' && !i.id.startsWith('gl-exp-')
    );
    const nextLedger = reconcileDepositYieldsInLedger(
      [...userEntries, ...INITIAL_GENERAL_LEDGER],
      deposits,
      suppressedDepositYieldIds
    );
    const upsertRows = INITIAL_GENERAL_LEDGER.map(item =>
      buildIndividualRecordRow('general_ledger', item)
    );

    void persistSupabaseMutation({
      snapshot: buildCurrentPayload({ generalLedger: nextLedger }),
      upsertRows,
    }).then(ok => {
      if (ok) {
        setGeneralLedger(nextLedger);
      }
    });
  };

  const refreshExternalSyncStatus = async (): Promise<void> => {
    try {
      const res = await fetch('/api/external-sync/status');
      const data = await res.json();
      if (data.success && data.config) {
        setExternalSyncConfig(data.config);
      }
    } catch {
      // Ignore offline
    }
  };

  useEffect(() => {
    if (isInitializedFromServer) {
      refreshExternalSyncStatus();
    }
  }, [isInitializedFromServer]);

  const saveExternalSyncConfig = async (
    endpointUrl: string,
    autoSync: boolean
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await fetch('/api/external-sync/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpointUrl, autoSync }),
      });
      const result = await res.json();
      if (result.success) {
        await refreshExternalSyncStatus();
        return { ok: true };
      }
      return { ok: false, error: result.error || 'تعذر حفظ الإعدادات' };
    } catch {
      return { ok: false, error: 'تعذر الاتصال بالخادم' };
    }
  };

  const testExternalSyncConnection = async (
    endpointUrl?: string
  ): Promise<{ ok: boolean; message: string }> => {
    try {
      const res = await fetch('/api/external-sync/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpointUrl }),
      });
      const result = await res.json();
      return {
        ok: Boolean(result.success),
        message: result.message || result.error || 'تعذر الاختبار',
      };
    } catch {
      return { ok: false, message: 'تعذر الاتصال بالخادم لإجراء الاختبار' };
    }
  };

  const pushToExternalSite = async (): Promise<{ ok: boolean; message: string }> => {
    try {
      const currentPayload = {
        settings,
        apartments,
        deposits,
        payments,
        waterLedger,
        waterAssessments,
        generalLedger,
        invoices,
        suppressedDepositYieldIds,
      };
      const res = await fetch('/api/external-sync/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: currentPayload }),
      });
      const result = await res.json();
      await refreshExternalSyncStatus();
      return {
        ok: Boolean(result.success),
        message: result.message || result.error || 'تعذر إرسال البيانات',
      };
    } catch {
      return { ok: false, message: 'تعذر الاتصال بالخادم أثناء الإرسال' };
    }
  };

  const pullFromExternalSite = async (): Promise<{ ok: boolean; message: string }> => {
    try {
      const res = await fetch('/api/external-sync/pull', {
        method: 'POST',
      });
      const result = await res.json();
      if (result.success && result.data) {
        applyLoadedPayload(result.data);
        setSyncStatus('synced');
        setLastSavedAt(result.data._savedAt || new Date().toISOString());
        await refreshServerBackups();
        await refreshExternalSyncStatus();
        return { ok: true, message: 'تم سحب وتحديث البيانات من الموقع الخارجي بنجاح.' };
      }
      return { ok: false, message: result.error || 'تعذر سحب البيانات من الموقع الخارجي' };
    } catch {
      return { ok: false, message: 'تعذر الاتصال بالخادم أثناء السحب' };
    }
  };

  return (
    <BuildingContext.Provider
      value={{
        settings,
        apartments,
        deposits,
        payments,
        waterLedger,
        waterAssessments,
        generalLedger,
        invoices,
        syncStatus,
        lastSavedAt,
        dbLoading,
        isMutating,
        dbError,
        clearDbError,
        supabaseStatus,
        refreshFromDatabase,
        seedInitialDataToSupabase,
        saveToServerNow,
        serverBackups,
        refreshServerBackups,
        createServerBackup,
        restoreServerBackup,
        deleteServerBackup,
        inspectBackupJSON,
        externalSyncConfig,
        refreshExternalSyncStatus,
        saveExternalSyncConfig,
        testExternalSyncConnection,
        pushToExternalSite,
        pullFromExternalSite,
        selectedYear,
        selectedMonth,
        setSelectedYear,
        setSelectedMonth,
        calculateMonthlyDue,
        getPaymentForApt,
        getApartmentMonthlyDepositYield,
        totalDepositsPrincipal,
        totalDepositsMonthlyYield,
        waterFundBalance,
        waterTotalIncome,
        waterTotalExpenses,
        generalFundBalance,
        generalTotalIncome,
        generalTotalExpenses,
        generalOpeningBalance,
        generalTotalSubscriptionsIncome,
        generalTotalDepositYieldsIncome,
        generalOtherIncome,
        urgentDepositAlerts,
        totalWaterShares,
        getCumulativeWaterDebtReport,
        recordCumulativeWaterPayment,
        getRecordedWaterMonths,
        updateSettings,
        updateApartment,
        addApartment,
        deleteApartment,
        addDeposit,
        updateDeposit,
        deleteDeposit,
        renewDeposit,
        recordPayment,
        togglePaymentStatus,
        addWaterLedgerItem,
        updateWaterLedgerItem,
        deleteWaterLedgerItem,
        getWaterAssessment,
        updateWaterAssessmentAmounts,
        toggleWaterPayment,
        recordWaterApartmentPayment,
        addGeneralLedgerItem,
        updateGeneralLedgerItem,
        updateGeneralLedgerOpeningBalance,
        deleteGeneralLedgerItem,
        syncDepositYieldsToLedger,
        addInvoice,
        updateInvoice,
        deleteInvoice,
        markInvoicePaid,
        importInvoicesFromLedgers,
        exportDataJSON,
        importDataJSON,
        resetToInitialData,
        loadOfficialExpenses2026,
      }}
    >
      {children}
    </BuildingContext.Provider>
  );

};

export const useBuilding = () => {
  const context = useContext(BuildingContext);
  if (!context) {
    throw new Error('useBuilding must be used within a BuildingProvider');
  }
  return context;
};
