export interface BuildingStatePayload {
  settings?: any;
  apartments?: any[];
  deposits?: any[];
  payments?: any[];
  waterLedger?: any[];
  waterAssessments?: any[];
  generalLedger?: any[];
  invoices?: any[];
  suppressedDepositYieldIds?: string[];
  _savedAt?: string;
}

export interface SupabaseTableRow {
  id: string;
  record_type: string;
  title: string | null;
  amount: number | null;
  entry_date: string | null;
  notes: string | null;
  payload: Record<string, any> | null;
  updated_at: string;
}

export const SNAPSHOT_ROW_ID = 'building_snapshot_main';

export function buildSnapshotRow(state: BuildingStatePayload): SupabaseTableRow {
  const now = new Date().toISOString();
  return {
    id: SNAPSHOT_ROW_ID,
    record_type: 'snapshot',
    title: state.settings?.buildingName || 'عمارة أولاد الملك',
    amount: null,
    entry_date: now.split('T')[0],
    notes: 'النسخة الكاملة لحالة منظومة العمارة',
    payload: {
      settings: state.settings,
      apartments: Array.isArray(state.apartments) ? state.apartments : [],
      deposits: Array.isArray(state.deposits) ? state.deposits : [],
      payments: Array.isArray(state.payments) ? state.payments : [],
      waterLedger: Array.isArray(state.waterLedger) ? state.waterLedger : [],
      waterAssessments: Array.isArray(state.waterAssessments) ? state.waterAssessments : [],
      generalLedger: Array.isArray(state.generalLedger) ? state.generalLedger : [],
      invoices: Array.isArray(state.invoices) ? state.invoices : [],
      suppressedDepositYieldIds: Array.isArray(state.suppressedDepositYieldIds)
        ? state.suppressedDepositYieldIds
        : [],
    },
    updated_at: now,
  };
}

export function buildIndividualRecordRow(
  recordType:
    | 'general_ledger'
    | 'water_ledger'
    | 'invoice'
    | 'payment'
    | 'deposit'
    | 'apartment'
    | 'water_assessment',
  item: Record<string, any>
): SupabaseTableRow {
  const now = new Date().toISOString();
  let title: string | null = null;
  let amount: number | null = null;
  let entryDate: string | null = null;
  let notes: string | null = null;

  if (recordType === 'general_ledger' || recordType === 'water_ledger') {
    title = item.title || null;
    amount = Number.isFinite(Number(item.amount)) ? Number(item.amount) : 0;
    entryDate = item.date || null;
    notes = item.description || null;
  } else if (recordType === 'invoice') {
    title = item.title ? `${item.invoiceNumber || ''} - ${item.title}`.trim() : item.invoiceNumber || null;
    amount = Number.isFinite(Number(item.amount)) ? Number(item.amount) : 0;
    entryDate = item.invoiceDate || null;
    notes = item.notes || item.vendorName || null;
  } else if (recordType === 'payment') {
    title = `اشتراك شقة ${item.aptId} (${item.month}/${item.year})`;
    amount = Number.isFinite(Number(item.paidAmount)) ? Number(item.paidAmount) : Number(item.dueAmount || 0);
    entryDate = item.paidDate || `${item.year}-${String(item.month).padStart(2, '0')}-01`;
    notes = item.notes || null;
  } else if (recordType === 'deposit') {
    title = item.name || null;
    amount = Number.isFinite(Number(item.principal)) ? Number(item.principal) : 0;
    entryDate = item.issueDate || null;
    notes = item.notes || null;
  } else if (recordType === 'apartment') {
    title = `شقة ${item.unitNumber} - ${item.residentName}`;
    amount = Number.isFinite(Number(item.fixedSubscriptionAmount))
      ? Number(item.fixedSubscriptionAmount)
      : 0;
    entryDate = null;
    notes = item.notes || null;
  } else if (recordType === 'water_assessment') {
    title = `تقييم مياه ${item.month}/${item.year}`;
    amount = Number.isFinite(Number(item.totalAmount)) ? Number(item.totalAmount) : 0;
    entryDate = item.billDate || null;
    notes = item.notes || null;
  }

  return {
    id: `${recordType}:${String(item.id)}`,
    record_type: recordType,
    title,
    amount,
    entry_date: entryDate,
    notes,
    payload: item,
    updated_at: now,
  };
}

export function buildAllSyncRows(state: BuildingStatePayload): SupabaseTableRow[] {
  const rows: SupabaseTableRow[] = [buildSnapshotRow(state)];
  (state.generalLedger || []).forEach((item) => {
    if (item?.id) rows.push(buildIndividualRecordRow('general_ledger', item));
  });
  (state.waterLedger || []).forEach((item) => {
    if (item?.id) rows.push(buildIndividualRecordRow('water_ledger', item));
  });
  (state.invoices || []).forEach((item) => {
    if (item?.id) rows.push(buildIndividualRecordRow('invoice', item));
  });
  (state.deposits || []).forEach((item) => {
    if (item?.id) rows.push(buildIndividualRecordRow('deposit', item));
  });
  (state.payments || []).forEach((item) => {
    if (item?.id) rows.push(buildIndividualRecordRow('payment', item));
  });
  (state.apartments || []).forEach((item) => {
    if (item?.id) rows.push(buildIndividualRecordRow('apartment', item));
  });
  (state.waterAssessments || []).forEach((item) => {
    if (item?.id) rows.push(buildIndividualRecordRow('water_assessment', item));
  });
  return rows;
}

export function rowsToBuildingPayload(rows: any[]): BuildingStatePayload | null {
  if (!Array.isArray(rows) || rows.length === 0) {
    return null;
  }

  const snapshotRow = rows.find((r) => r?.id === SNAPSHOT_ROW_ID || r?.record_type === 'snapshot');
  const snapshotUpdatedAt = snapshotRow?.updated_at ? Date.parse(String(snapshotRow.updated_at)) : 0;

  const extraGeneralLedger: any[] = [];
  const extraWaterLedger: any[] = [];
  const extraInvoices: any[] = [];
  const extraDeposits: any[] = [];
  const extraPayments: any[] = [];
  const extraApartments: any[] = [];
  const extraWaterAssessments: any[] = [];
  let maxUpdatedAt = snapshotRow?.updated_at ? String(snapshotRow.updated_at) : '';

  rows.forEach((row) => {
    if (!row || typeof row !== 'object') return;
    if (row.id === SNAPSHOT_ROW_ID || row.record_type === 'snapshot') return;

    const rowUpdatedStr = row.updated_at ? String(row.updated_at) : '';
    if (rowUpdatedStr && (!maxUpdatedAt || rowUpdatedStr > maxUpdatedAt)) {
      maxUpdatedAt = rowUpdatedStr;
    }

    const rowUpdatedMs = rowUpdatedStr ? Date.parse(rowUpdatedStr) : 0;
    // When snapshotRow exists, only merge individual rows that were updated strictly after snapshotRow
    if (snapshotRow && snapshotUpdatedAt > 0 && rowUpdatedMs > 0 && rowUpdatedMs <= snapshotUpdatedAt) {
      return;
    }

    const rType = String(row.record_type || '').trim();
    const p =
      row.payload && typeof row.payload === 'object' && Object.keys(row.payload).length > 0
        ? row.payload
        : null;

    if (rType === 'general_ledger' && p) {
      extraGeneralLedger.push(p);
    } else if (rType === 'water_ledger' && p) {
      extraWaterLedger.push(p);
    } else if (rType === 'invoice' && p) {
      extraInvoices.push(p);
    } else if (rType === 'deposit' && p) {
      extraDeposits.push(p);
    } else if (rType === 'payment' && p) {
      extraPayments.push(p);
    } else if (rType === 'apartment' && p) {
      extraApartments.push(p);
    } else if (rType === 'water_assessment' && p) {
      extraWaterAssessments.push(p);
    } else if (!snapshotRow && (row.title || row.amount !== undefined)) {
      extraGeneralLedger.push({
        id: String(row.id || `sb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`),
        type: 'expense',
        category: 'other',
        title: String(row.title || 'سجل من Supabase'),
        amount: Number(row.amount || 0),
        date: String(row.entry_date || row.date || new Date().toISOString().split('T')[0]),
        description: row.notes ? String(row.notes) : undefined,
      });
    }
  });

  const mergeById = (base: any[], extras: any[]) => {
    if (!extras.length) return base;
    const map = new Map<string, any>();
    base.forEach((item) => {
      if (item && item.id) map.set(String(item.id), item);
    });
    extras.forEach((item) => {
      if (item && item.id) map.set(String(item.id), item);
    });
    return Array.from(map.values());
  };

  if (snapshotRow && snapshotRow.payload && typeof snapshotRow.payload === 'object') {
    const p = snapshotRow.payload;
    return {
      settings: p.settings,
      apartments: mergeById(Array.isArray(p.apartments) ? p.apartments : [], extraApartments),
      deposits: mergeById(Array.isArray(p.deposits) ? p.deposits : [], extraDeposits),
      payments: mergeById(Array.isArray(p.payments) ? p.payments : [], extraPayments),
      waterLedger: mergeById(Array.isArray(p.waterLedger) ? p.waterLedger : [], extraWaterLedger),
      waterAssessments: mergeById(
        Array.isArray(p.waterAssessments) ? p.waterAssessments : [],
        extraWaterAssessments
      ),
      generalLedger: mergeById(
        Array.isArray(p.generalLedger) ? p.generalLedger : [],
        extraGeneralLedger
      ),
      invoices: mergeById(Array.isArray(p.invoices) ? p.invoices : [], extraInvoices),
      suppressedDepositYieldIds: Array.isArray(p.suppressedDepositYieldIds)
        ? p.suppressedDepositYieldIds
        : [],
      _savedAt: maxUpdatedAt || snapshotRow.updated_at || new Date().toISOString(),
    };
  }

  return {
    ...(extraApartments.length > 0 ? { apartments: extraApartments } : {}),
    ...(extraDeposits.length > 0 ? { deposits: extraDeposits } : {}),
    ...(extraPayments.length > 0 ? { payments: extraPayments } : {}),
    ...(extraWaterLedger.length > 0 ? { waterLedger: extraWaterLedger } : {}),
    ...(extraWaterAssessments.length > 0 ? { waterAssessments: extraWaterAssessments } : {}),
    ...(extraGeneralLedger.length > 0 ? { generalLedger: extraGeneralLedger } : {}),
    ...(extraInvoices.length > 0 ? { invoices: extraInvoices } : {}),
    _savedAt: maxUpdatedAt || new Date().toISOString(),
  };
}
