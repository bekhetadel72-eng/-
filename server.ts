import 'dotenv/config';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  buildAllSyncRows,
  buildSnapshotRow,
  rowsToBuildingPayload,
} from './src/lib/supabaseMapper.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
const DATA_DIR = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'building_data.json');
const BACKUPS_DIR = path.join(DATA_DIR, 'backups');
const EXTERNAL_SYNC_CONFIG_FILE = path.join(DATA_DIR, 'external_sync_config.json');
const MAX_SERVER_BACKUPS = 30;

// Supabase server-side client (reads SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_TABLE from process.env)
function getSupabaseSettings() {
  const url = (
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    ''
  ).trim();
  const anonKey = (
    process.env.SUPABASE_ANON_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_PUBLISHABLE_DEFAULT_KEY ||
    process.env.SUPABASE_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY ||
    ''
  ).trim();
  const tableName = (
    process.env.SUPABASE_TABLE ||
    process.env.VITE_SUPABASE_TABLE ||
    'building_records'
  ).trim();
  const safeTable = /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(tableName) ? tableName : 'building_records';
  const configured = Boolean(url && isValidHttpUrl(url) && anonKey);
  return { url, anonKey, tableName: safeTable, configured };
}

let cachedSupabaseClient: SupabaseClient | null = null;
let cachedSupabaseSignature = '';

function getServerSupabaseClient(): {
  client: SupabaseClient | null;
  tableName: string;
  configured: boolean;
} {
  const { url, anonKey, tableName, configured } = getSupabaseSettings();
  if (!configured) {
    return { client: null, tableName, configured: false };
  }
  const sig = `${url}|${anonKey}`;
  if (!cachedSupabaseClient || cachedSupabaseSignature !== sig) {
    cachedSupabaseClient = createClient(url, anonKey, {
      auth: { persistSession: false },
    });
    cachedSupabaseSignature = sig;
  }
  return { client: cachedSupabaseClient, tableName, configured: true };
}

function translateServerSupabaseError(err: any, tableName: string): { status: number; message: string } {
  const code = String(err?.code || '');
  const msg = String(err?.message || '');
  const rawStatus = Number(err?.status || 0);

  if (code === '42501' || rawStatus === 401 || rawStatus === 403 || /permission denied|row-level security|JWT/i.test(msg)) {
    return {
      status: 403,
      message: 'تعذر الوصول إلى Supabase بسبب الصلاحيات أو سياسة الأمان (RLS). يرجى التحقق من مفتاح الوصول (Anon Key) وصلاحيات الجدول.',
    };
  }
  if (code === '42P01' || code === 'PGRST205' || /relation .* does not exist|Could not find the table/i.test(msg)) {
    return {
      status: 404,
      message: `الجدول "${tableName}" غير موجود في قاعدة بيانات Supabase. يرجى إنشاء الجدول أولاً عبر SQL Editor.`,
    };
  }
  if (code === 'PGRST204' || /column .* does not exist|Could not find the .* column/i.test(msg)) {
    return {
      status: 400,
      message: `بعض الأعمدة المطلوبة غير متوفرة في جدول "${tableName}" بقاعدة بيانات Supabase.`,
    };
  }
  if (/fetch failed|ENOTFOUND|ETIMEDOUT|ECONNREFUSED|timeout/i.test(msg)) {
    return {
      status: 502,
      message: 'تعذر الاتصال بخادم Supabase. يرجى التحقق من رابط المشروع (Project URL) والاتصال بالإنترنت.',
    };
  }
  return {
    status: 500,
    message: msg ? `خطأ في قاعدة بيانات Supabase: ${msg}` : 'حدث خطأ غير متوقع في الاتصال بقاعدة بيانات Supabase.',
  };
}

// Ensure data and backups directories exist
for (const dir of [DATA_DIR, BACKUPS_DIR]) {
  if (!fs.existsSync(dir)) {
    try {
      fs.mkdirSync(dir, { recursive: true });
    } catch (err) {
      console.error(`Failed to create directory ${dir}:`, err);
    }
  }
}

interface BackupSnapshotMeta {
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

function sanitizeBackupId(id: string): string | null {
  if (!id || !/^[a-zA-Z0-9._-]+$/.test(id) || id.includes('..')) {
    return null;
  }
  return id;
}

function extractCounts(data: any) {
  return {
    apartments: Array.isArray(data?.apartments) ? data.apartments.length : 0,
    deposits: Array.isArray(data?.deposits) ? data.deposits.length : 0,
    payments: Array.isArray(data?.payments) ? data.payments.length : 0,
    waterLedger: Array.isArray(data?.waterLedger) ? data.waterLedger.length : 0,
    waterAssessments: Array.isArray(data?.waterAssessments) ? data.waterAssessments.length : 0,
    generalLedger: Array.isArray(data?.generalLedger) ? data.generalLedger.length : 0,
    invoices: Array.isArray(data?.invoices) ? data.invoices.length : 0,
  };
}

function pruneOldBackups() {
  try {
    const files = fs
      .readdirSync(BACKUPS_DIR)
      .filter((f) => f.endsWith('.json'))
      .map((f) => {
        const fullPath = path.join(BACKUPS_DIR, f);
        const stat = fs.statSync(fullPath);
        return { name: f, fullPath, mtimeMs: stat.mtimeMs };
      })
      .sort((a, b) => b.mtimeMs - a.mtimeMs);

    if (files.length > MAX_SERVER_BACKUPS) {
      for (const oldFile of files.slice(MAX_SERVER_BACKUPS)) {
        fs.unlinkSync(oldFile.fullPath);
      }
    }
  } catch (err) {
    console.error('Failed to prune old backups:', err);
  }
}

function createServerBackupSnapshot(
  payload: any,
  reason: BackupSnapshotMeta['reason'],
  label: string
): BackupSnapshotMeta | null {
  try {
    if (!payload || typeof payload !== 'object') return null;
    const now = new Date();
    const safeTimestamp = now.toISOString().replace(/[:.]/g, '-');
    const id = `backup_${safeTimestamp}_${reason}`;
    const filename = `${id}.json`;
    const fullPath = path.join(BACKUPS_DIR, filename);

    const snapshotPayload = {
      version: 2,
      exportedAt: now.toISOString(),
      backupReason: reason,
      backupLabel: label,
      settings: payload.settings,
      apartments: Array.isArray(payload.apartments) ? payload.apartments : [],
      deposits: Array.isArray(payload.deposits) ? payload.deposits : [],
      payments: Array.isArray(payload.payments) ? payload.payments : [],
      waterLedger: Array.isArray(payload.waterLedger) ? payload.waterLedger : [],
      waterAssessments: Array.isArray(payload.waterAssessments) ? payload.waterAssessments : [],
      generalLedger: Array.isArray(payload.generalLedger) ? payload.generalLedger : [],
      invoices: Array.isArray(payload.invoices) ? payload.invoices : [],
      suppressedDepositYieldIds: Array.isArray(payload.suppressedDepositYieldIds)
        ? payload.suppressedDepositYieldIds
        : [],
    };

    const serialized = JSON.stringify(snapshotPayload, null, 2);
    fs.writeFileSync(fullPath, serialized, 'utf-8');
    pruneOldBackups();

    return {
      id,
      filename,
      createdAt: snapshotPayload.exportedAt,
      reason,
      label,
      sizeBytes: Buffer.byteLength(serialized, 'utf-8'),
      counts: extractCounts(snapshotPayload),
    };
  } catch (err) {
    console.error('Error creating server backup snapshot:', err);
    return null;
  }
}

function listServerBackups(): BackupSnapshotMeta[] {
  try {
    if (!fs.existsSync(BACKUPS_DIR)) return [];
    const files = fs.readdirSync(BACKUPS_DIR).filter((f) => f.endsWith('.json'));
    const metas: BackupSnapshotMeta[] = [];

    for (const file of files) {
      try {
        const fullPath = path.join(BACKUPS_DIR, file);
        const stat = fs.statSync(fullPath);
        const raw = fs.readFileSync(fullPath, 'utf-8');
        const parsed = JSON.parse(raw);
        const id = file.replace(/\.json$/, '');
        metas.push({
          id,
          filename: file,
          createdAt: parsed.exportedAt || stat.mtime.toISOString(),
          reason: parsed.backupReason || 'manual',
          label: parsed.backupLabel || 'نسخة احتياطية',
          sizeBytes: stat.size,
          counts: extractCounts(parsed),
        });
      } catch {
        // Ignore malformed backup file
      }
    }

    return metas.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    console.error('Error listing server backups:', err);
    return [];
  }
}

function ensureDailyAutoBackup(payload: any) {
  try {
    const todayPrefix = new Date().toISOString().split('T')[0];
    const existingToday = listServerBackups().some(
      (b) => b.reason === 'auto-daily' && b.createdAt.startsWith(todayPrefix)
    );
    if (!existingToday && Array.isArray(payload?.apartments) && payload.apartments.length > 0) {
      createServerBackupSnapshot(payload, 'auto-daily', `نسخة يومية تلقائية (${todayPrefix})`);
    }
  } catch (err) {
    console.error('Auto-daily backup check failed:', err);
  }
}

interface ExternalSyncConfig {
  endpointUrl: string;
  autoSync: boolean;
  lastSyncedAt: string | null;
  lastSyncStatus: 'idle' | 'success' | 'error';
  lastSyncMessage: string | null;
}

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function readExternalSyncConfig(): ExternalSyncConfig {
  const envUrl = (process.env.EXTERNAL_SITE_URL || '').trim();
  const defaults: ExternalSyncConfig = {
    endpointUrl: isValidHttpUrl(envUrl) ? envUrl : '',
    autoSync: false,
    lastSyncedAt: null,
    lastSyncStatus: 'idle',
    lastSyncMessage: null,
  };
  try {
    if (fs.existsSync(EXTERNAL_SYNC_CONFIG_FILE)) {
      const raw = JSON.parse(fs.readFileSync(EXTERNAL_SYNC_CONFIG_FILE, 'utf-8'));
      const savedUrl = typeof raw.endpointUrl === 'string' ? raw.endpointUrl.trim() : '';
      return {
        endpointUrl: savedUrl || defaults.endpointUrl,
        autoSync: Boolean(raw.autoSync),
        lastSyncedAt: raw.lastSyncedAt || null,
        lastSyncStatus: raw.lastSyncStatus || 'idle',
        lastSyncMessage: raw.lastSyncMessage || null,
      };
    }
  } catch {
    // Fallback to defaults
  }
  return defaults;
}

function writeExternalSyncConfig(next: ExternalSyncConfig) {
  try {
    fs.writeFileSync(EXTERNAL_SYNC_CONFIG_FILE, JSON.stringify(next, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to save external sync config:', err);
  }
}

function sanitizePublicBuildingData(parsed: any) {
  const safeSettings = parsed?.settings
    ? {
        ...parsed.settings,
        treasurerPhone: undefined,
      }
    : undefined;
  const safeApartments = Array.isArray(parsed?.apartments)
    ? parsed.apartments.map((apt: any) => {
        const { phone, ...rest } = apt || {};
        return rest;
      })
    : [];
  return {
    version: 2,
    exportedAt: parsed?._savedAt || new Date().toISOString(),
    settings: safeSettings,
    apartments: safeApartments,
    deposits: Array.isArray(parsed?.deposits) ? parsed.deposits : [],
    payments: Array.isArray(parsed?.payments) ? parsed.payments : [],
    waterLedger: Array.isArray(parsed?.waterLedger) ? parsed.waterLedger : [],
    waterAssessments: Array.isArray(parsed?.waterAssessments) ? parsed.waterAssessments : [],
    generalLedger: Array.isArray(parsed?.generalLedger) ? parsed.generalLedger : [],
    invoices: Array.isArray(parsed?.invoices)
      ? parsed.invoices.map((inv: any) => {
          const { attachmentDataUrl, ...rest } = inv || {};
          return rest;
        })
      : [],
    suppressedDepositYieldIds: Array.isArray(parsed?.suppressedDepositYieldIds)
      ? parsed.suppressedDepositYieldIds
      : [],
  };
}

async function pushToExternalEndpoint(payload: any): Promise<{ ok: boolean; status?: number; message: string }> {
  const cfg = readExternalSyncConfig();
  if (!cfg.endpointUrl || !isValidHttpUrl(cfg.endpointUrl)) {
    return { ok: false, message: 'لم يتم تحديد رابط صالح للموقع الخارجي' };
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    Accept: 'application/json',
  };
  const apiKey = (process.env.EXTERNAL_SITE_API_KEY || '').trim();
  if (apiKey) {
    headers['Authorization'] = `Bearer ${apiKey}`;
  }

  try {
    const response = await fetch(cfg.endpointUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        source: 'omda_building_accounting',
        syncedAt: new Date().toISOString(),
        data: payload,
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      const msg = `رفض الموقع الخارجي الطلب (HTTP ${response.status})`;
      writeExternalSyncConfig({
        ...cfg,
        lastSyncStatus: 'error',
        lastSyncMessage: msg,
      });
      return { ok: false, status: response.status, message: msg };
    }

    const now = new Date().toISOString();
    writeExternalSyncConfig({
      ...cfg,
      lastSyncedAt: now,
      lastSyncStatus: 'success',
      lastSyncMessage: `تمت المزامنة بنجاح (HTTP ${response.status})`,
    });
    return { ok: true, status: response.status, message: `تمت المزامنة بنجاح (HTTP ${response.status})` };
  } catch (err: any) {
    const msg = `تعذر الاتصال بالموقع الخارجي: ${err?.message || 'خطأ شبكة'}`;
    writeExternalSyncConfig({
      ...cfg,
      lastSyncStatus: 'error',
      lastSyncMessage: msg,
    });
    return { ok: false, message: msg };
  }
}

app.use(express.json({ limit: '20mb' }));

// Healthcheck
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ============================================================
// Supabase Primary Database Routes
// ============================================================
app.get('/api/supabase/status', (req, res) => {
  const { configured, tableName } = getServerSupabaseClient();
  return res.json({
    success: true,
    configured,
    tableName,
    mode: configured ? 'supabase' : 'local_disk',
  });
});

app.get('/api/supabase/data', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const { client, tableName, configured } = getServerSupabaseClient();
  if (!configured || !client) {
    return res.status(400).json({
      success: false,
      notConfigured: true,
      error: 'لم يتم ضبط إعدادات الاتصال بـ Supabase (SUPABASE_URL و SUPABASE_ANON_KEY).',
    });
  }

  try {
    const { data, error } = await client
      .from(tableName)
      .select('*')
      .order('updated_at', { ascending: false });

    if (error) {
      const translated = translateServerSupabaseError(error, tableName);
      return res.status(translated.status).json({
        success: false,
        error: translated.message,
      });
    }

    const mapped = rowsToBuildingPayload(data || []);
    return res.json({
      success: true,
      source: 'supabase',
      tableName,
      rowCount: Array.isArray(data) ? data.length : 0,
      data: mapped,
    });
  } catch (err: any) {
    const translated = translateServerSupabaseError(err, tableName);
    return res.status(translated.status).json({
      success: false,
      error: translated.message,
    });
  }
});

app.post('/api/supabase/sync', async (req, res) => {
  const { client, tableName, configured } = getServerSupabaseClient();
  if (!configured || !client) {
    return res.status(400).json({
      success: false,
      notConfigured: true,
      error: 'لم يتم ضبط إعدادات الاتصال بـ Supabase (SUPABASE_URL و SUPABASE_ANON_KEY).',
    });
  }

  try {
    const payload = req.body;
    if (!payload || typeof payload !== 'object') {
      return res.status(400).json({ success: false, error: 'بيانات غير صالحة للحفظ' });
    }

    const rows = buildAllSyncRows(payload);
    const { error } = await client.from(tableName).upsert(rows, { onConflict: 'id' });

    if (error) {
      const translated = translateServerSupabaseError(error, tableName);
      return res.status(translated.status).json({
        success: false,
        error: translated.message,
      });
    }

    // Mirror locally for emergency server backups
    const dataToSave = { ...payload, _savedAt: new Date().toISOString() };
    fs.writeFileSync(DATA_FILE, JSON.stringify(dataToSave, null, 2), 'utf-8');
    ensureDailyAutoBackup(dataToSave);

    return res.json({
      success: true,
      source: 'supabase',
      syncedRows: rows.length,
    });
  } catch (err: any) {
    const translated = translateServerSupabaseError(err, tableName);
    return res.status(translated.status).json({
      success: false,
      error: translated.message,
    });
  }
});

app.post('/api/supabase/record', async (req, res) => {
  const { client, tableName, configured } = getServerSupabaseClient();
  if (!configured || !client) {
    return res.status(400).json({
      success: false,
      notConfigured: true,
      error: 'لم يتم ضبط إعدادات الاتصال بـ Supabase.',
    });
  }

  try {
    const { row, rows, snapshot } = req.body || {};
    const upsertRows: any[] = [];
    if (Array.isArray(rows)) {
      rows.forEach((r) => {
        if (r && r.id) upsertRows.push(r);
      });
    } else if (row && row.id) {
      upsertRows.push(row);
    }
    if (snapshot && typeof snapshot === 'object') {
      upsertRows.push(buildSnapshotRow(snapshot));
    }

    if (upsertRows.length === 0) {
      return res.status(400).json({ success: false, error: 'لا توجد سجلات صالحة للحفظ' });
    }

    const { error } = await client.from(tableName).upsert(upsertRows, { onConflict: 'id' });
    if (error) {
      const translated = translateServerSupabaseError(error, tableName);
      return res.status(translated.status).json({
        success: false,
        error: translated.message,
      });
    }

    if (snapshot && typeof snapshot === 'object') {
      const dataToSave = { ...snapshot, _savedAt: new Date().toISOString() };
      fs.writeFileSync(DATA_FILE, JSON.stringify(dataToSave, null, 2), 'utf-8');
    }

    return res.json({ success: true, source: 'supabase' });
  } catch (err: any) {
    const translated = translateServerSupabaseError(err, tableName);
    return res.status(translated.status).json({
      success: false,
      error: translated.message,
    });
  }
});

app.delete('/api/supabase/record/:recordId', async (req, res) => {
  const { client, tableName, configured } = getServerSupabaseClient();
  if (!configured || !client) {
    return res.status(400).json({
      success: false,
      notConfigured: true,
      error: 'لم يتم ضبط إعدادات الاتصال بـ Supabase.',
    });
  }

  try {
    const recordId = String(req.params.recordId || '').trim();
    if (!recordId || recordId.length > 200) {
      return res.status(400).json({ success: false, error: 'معرف السجل غير صالح' });
    }

    const { error } = await client.from(tableName).delete().eq('id', recordId);
    if (error) {
      const translated = translateServerSupabaseError(error, tableName);
      return res.status(translated.status).json({
        success: false,
        error: translated.message,
      });
    }

    const snapshot = req.body?.snapshot;
    if (snapshot && typeof snapshot === 'object') {
      const snapRow = buildSnapshotRow(snapshot);
      const { error: snapError } = await client
        .from(tableName)
        .upsert([snapRow], { onConflict: 'id' });
      if (snapError) {
        const translated = translateServerSupabaseError(snapError, tableName);
        return res.status(translated.status).json({
          success: false,
          error: translated.message,
        });
      }
      const dataToSave = { ...snapshot, _savedAt: new Date().toISOString() };
      fs.writeFileSync(DATA_FILE, JSON.stringify(dataToSave, null, 2), 'utf-8');
    }

    return res.json({ success: true, source: 'supabase' });
  } catch (err: any) {
    const translated = translateServerSupabaseError(err, tableName);
    return res.status(translated.status).json({
      success: false,
      error: translated.message,
    });
  }
});

// GET /api/building-data - Load saved building data (Supabase primary if configured, else server disk)
app.get('/api/building-data', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const { client, tableName, configured } = getServerSupabaseClient();

  if (configured && client) {
    try {
      const { data, error } = await client
        .from(tableName)
        .select('*')
        .order('updated_at', { ascending: false });

      if (error) {
        const translated = translateServerSupabaseError(error, tableName);
        return res.status(translated.status).json({
          success: false,
          source: 'supabase',
          supabaseConfigured: true,
          error: translated.message,
        });
      }

      const mapped = rowsToBuildingPayload(data || []);
      return res.json({
        success: true,
        data: mapped,
        source: 'supabase',
        supabaseConfigured: true,
        tableName,
        rowCount: Array.isArray(data) ? data.length : 0,
      });
    } catch (err: any) {
      const translated = translateServerSupabaseError(err, tableName);
      return res.status(translated.status).json({
        success: false,
        source: 'supabase',
        supabaseConfigured: true,
        error: translated.message,
      });
    }
  }

  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      return res.json({
        success: true,
        data: parsed,
        source: 'server_disk',
        supabaseConfigured: false,
      });
    }
    return res.json({
      success: true,
      data: null,
      source: 'none',
      supabaseConfigured: false,
    });
  } catch (err) {
    console.error('Error reading data file:', err);
    return res.status(500).json({ success: false, error: 'Failed to read data from server' });
  }
});

// GET /api/building-data/download - Download full live building_data.json as a restorable backup file
app.get('/api/building-data/download', (req, res) => {
  try {
    if (!fs.existsSync(DATA_FILE)) {
      return res.status(404).json({ success: false, error: 'No saved server data found yet' });
    }
    const raw = fs.readFileSync(DATA_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    const now = new Date();
    const datePart = now.toISOString().split('T')[0];
    const filename = `omda_building_full_backup_${datePart}.json`;

    const fullPayload = {
      version: 2,
      format: 'omda_building_full_backup',
      exportedAt: now.toISOString(),
      buildingName: parsed?.settings?.buildingName || 'عمارة أولاد الملك',
      counts: extractCounts(parsed),
      settings: parsed.settings,
      apartments: Array.isArray(parsed.apartments) ? parsed.apartments : [],
      deposits: Array.isArray(parsed.deposits) ? parsed.deposits : [],
      payments: Array.isArray(parsed.payments) ? parsed.payments : [],
      waterLedger: Array.isArray(parsed.waterLedger) ? parsed.waterLedger : [],
      waterAssessments: Array.isArray(parsed.waterAssessments) ? parsed.waterAssessments : [],
      generalLedger: Array.isArray(parsed.generalLedger) ? parsed.generalLedger : [],
      invoices: Array.isArray(parsed.invoices) ? parsed.invoices : [],
      suppressedDepositYieldIds: Array.isArray(parsed.suppressedDepositYieldIds)
        ? parsed.suppressedDepositYieldIds
        : [],
    };

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(JSON.stringify(fullPayload, null, 2));
  } catch (err) {
    console.error('Error downloading full building backup:', err);
    return res.status(500).json({ success: false, error: 'Failed to download backup' });
  }
});

// POST /api/building-data - Save building data persistently (Supabase primary if configured, plus server disk)
app.post('/api/building-data', async (req, res) => {
  try {
    const payload = req.body;
    if (!payload || typeof payload !== 'object') {
      return res.status(400).json({ success: false, error: 'Invalid payload' });
    }

    const { client, tableName, configured } = getServerSupabaseClient();
    if (configured && client) {
      const snapRow = buildSnapshotRow(payload);
      const { error } = await client.from(tableName).upsert([snapRow], { onConflict: 'id' });
      if (error) {
        const translated = translateServerSupabaseError(error, tableName);
        return res.status(translated.status).json({
          success: false,
          source: 'supabase',
          error: translated.message,
        });
      }
    }

    // Write atomically to disk backup
    const dataToSave = {
      ...payload,
      _savedAt: new Date().toISOString(),
    };
    fs.writeFileSync(DATA_FILE, JSON.stringify(dataToSave, null, 2), 'utf-8');
    ensureDailyAutoBackup(dataToSave);

    // Trigger asynchronous external website auto-sync if enabled
    const syncCfg = readExternalSyncConfig();
    if (syncCfg.autoSync && syncCfg.endpointUrl && isValidHttpUrl(syncCfg.endpointUrl)) {
      void pushToExternalEndpoint(dataToSave);
    }

    return res.json({
      success: true,
      source: configured ? 'supabase' : 'server_disk',
      message: configured
        ? 'تم حفظ البيانات في قاعدة بيانات Supabase بنجاح'
        : 'Data saved successfully on server disk',
    });
  } catch (err) {
    console.error('Error saving data file:', err);
    return res.status(500).json({ success: false, error: 'Failed to save data on server' });
  }
});

// ============================================================
// Public Read-Only API (CORS enabled for external websites)
// ============================================================
app.options('/api/public/*', (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  return res.status(204).end();
});

app.get('/api/public/building-data', (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (!fs.existsSync(DATA_FILE)) {
      return res.json({ success: true, data: null });
    }
    const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
    return res.json({
      success: true,
      readOnly: true,
      data: sanitizePublicBuildingData(parsed),
    });
  } catch (err) {
    console.error('Error serving public building data:', err);
    return res.status(500).json({ success: false, error: 'Failed to read public data' });
  }
});

app.get('/api/public/summary', (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (!fs.existsSync(DATA_FILE)) {
      return res.json({ success: true, summary: null });
    }
    const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
    const safe = sanitizePublicBuildingData(parsed);
    const generalIncome = safe.generalLedger
      .filter((i: any) => i.type === 'income')
      .reduce((s: number, i: any) => s + Number(i.amount || 0), 0);
    const generalExpenses = safe.generalLedger
      .filter((i: any) => i.type === 'expense')
      .reduce((s: number, i: any) => s + Number(i.amount || 0), 0);
    const waterIncome = safe.waterLedger
      .filter((i: any) => i.type === 'income')
      .reduce((s: number, i: any) => s + Number(i.amount || 0), 0);
    const waterExpenses = safe.waterLedger
      .filter((i: any) => i.type === 'expense')
      .reduce((s: number, i: any) => s + Number(i.amount || 0), 0);
    const totalDepositsPrincipal = safe.deposits
      .filter((d: any) => d.status === 'active')
      .reduce((s: number, d: any) => s + Number(d.principal || 0), 0);

    return res.json({
      success: true,
      readOnly: true,
      summary: {
        buildingName: safe.settings?.buildingName || 'عمارة أولاد الملك',
        address: safe.settings?.address || '',
        updatedAt: safe.exportedAt,
        apartmentsCount: safe.apartments.length,
        totalDepositsPrincipal,
        generalFundIncome: Number(generalIncome.toFixed(2)),
        generalFundExpenses: Number(generalExpenses.toFixed(2)),
        generalFundBalance: Number((generalIncome - generalExpenses).toFixed(2)),
        waterFundIncome: Number(waterIncome.toFixed(2)),
        waterFundExpenses: Number(waterExpenses.toFixed(2)),
        waterFundBalance: Number((waterIncome - waterExpenses).toFixed(2)),
      },
    });
  } catch (err) {
    console.error('Error serving public summary:', err);
    return res.status(500).json({ success: false, error: 'Failed to read public summary' });
  }
});

// ============================================================
// External Website Sync Proxy Routes
// ============================================================
app.get('/api/external-sync/status', (req, res) => {
  const cfg = readExternalSyncConfig();
  const baseUrl =
    process.env.APP_URL && isValidHttpUrl(process.env.APP_URL)
      ? process.env.APP_URL.replace(/\/$/, '')
      : `${req.protocol}://${req.get('host')}`;
  return res.json({
    success: true,
    config: {
      ...cfg,
      hasEnvApiKey: Boolean((process.env.EXTERNAL_SITE_API_KEY || '').trim()),
      publicReadEndpoint: `${baseUrl}/api/public/building-data`,
      publicSummaryEndpoint: `${baseUrl}/api/public/summary`,
    },
  });
});

app.post('/api/external-sync/config', (req, res) => {
  try {
    const { endpointUrl = '', autoSync = false } = req.body || {};
    const trimmedUrl = String(endpointUrl).trim();
    if (trimmedUrl && !isValidHttpUrl(trimmedUrl)) {
      return res.status(400).json({
        success: false,
        error: 'يرجى إدخال رابط يبدأ بـ https:// أو http://',
      });
    }
    const prev = readExternalSyncConfig();
    const updated: ExternalSyncConfig = {
      ...prev,
      endpointUrl: trimmedUrl,
      autoSync: Boolean(autoSync),
    };
    writeExternalSyncConfig(updated);
    return res.json({
      success: true,
      config: {
        ...updated,
        hasEnvApiKey: Boolean((process.env.EXTERNAL_SITE_API_KEY || '').trim()),
      },
    });
  } catch (err) {
    console.error('Error saving external sync config:', err);
    return res.status(500).json({ success: false, error: 'Failed to save sync config' });
  }
});

app.post('/api/external-sync/test', async (req, res) => {
  const cfg = readExternalSyncConfig();
  const targetUrl = String(req.body?.endpointUrl || cfg.endpointUrl || '').trim();
  if (!targetUrl || !isValidHttpUrl(targetUrl)) {
    return res.status(400).json({
      success: false,
      error: 'يرجى إدخال رابط الموقع الخارجي أولاً',
    });
  }
  const headers: Record<string, string> = { Accept: 'application/json' };
  const apiKey = (process.env.EXTERNAL_SITE_API_KEY || '').trim();
  if (apiKey) {
    headers['Authorization'] = `Bearer ${apiKey}`;
  }
  const start = Date.now();
  try {
    const response = await fetch(targetUrl, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(7000),
    });
    const latencyMs = Date.now() - start;
    return res.json({
      success: response.ok,
      status: response.status,
      latencyMs,
      message: response.ok
        ? `الاتصال ناجح (HTTP ${response.status} · ${latencyMs}ms)`
        : `استجاب الموقع برمز HTTP ${response.status}`,
    });
  } catch (err: any) {
    return res.status(502).json({
      success: false,
      message: `تعذر الوصول إلى الرابط: ${err?.message || 'خطأ اتصال'}`,
    });
  }
});

app.post('/api/external-sync/push', async (req, res) => {
  try {
    let payload = req.body?.data;
    if (!payload && fs.existsSync(DATA_FILE)) {
      payload = JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
    }
    if (!payload) {
      return res.status(400).json({ success: false, error: 'لا توجد بيانات للإرسال' });
    }
    const result = await pushToExternalEndpoint(payload);
    return res.status(result.ok ? 200 : 502).json({
      success: result.ok,
      message: result.message,
      config: {
        ...readExternalSyncConfig(),
        hasEnvApiKey: Boolean((process.env.EXTERNAL_SITE_API_KEY || '').trim()),
      },
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Push failed' });
  }
});

app.post('/api/external-sync/pull', async (req, res) => {
  try {
    const cfg = readExternalSyncConfig();
    if (!cfg.endpointUrl || !isValidHttpUrl(cfg.endpointUrl)) {
      return res.status(400).json({ success: false, error: 'لم يتم تحديد رابط الموقع الخارجي' });
    }
    const headers: Record<string, string> = { Accept: 'application/json' };
    const apiKey = (process.env.EXTERNAL_SITE_API_KEY || '').trim();
    if (apiKey) {
      headers['Authorization'] = `Bearer ${apiKey}`;
    }
    const response = await fetch(cfg.endpointUrl, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      return res.status(502).json({
        success: false,
        error: `رفض الموقع الخارجي السحب (HTTP ${response.status})`,
      });
    }
    const rawJson: any = await response.json();
    const candidate = rawJson?.data?.apartments ? rawJson.data : rawJson;
    if (!candidate || !Array.isArray(candidate.apartments)) {
      return res.status(400).json({
        success: false,
        error: 'استجابة الموقع الخارجي لا تحتوي على بنية بيانات العمارة المطلوبة',
      });
    }

    // Create pre-restore safety snapshot before overwriting local data
    if (fs.existsSync(DATA_FILE)) {
      createServerBackupSnapshot(
        JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8')),
        'pre-restore',
        'نسخة أمان تلقائية قبل السحب من الموقع الخارجي'
      );
    }

    const restoredPayload = {
      ...candidate,
      _savedAt: new Date().toISOString(),
    };
    fs.writeFileSync(DATA_FILE, JSON.stringify(restoredPayload, null, 2), 'utf-8');
    writeExternalSyncConfig({
      ...cfg,
      lastSyncedAt: new Date().toISOString(),
      lastSyncStatus: 'success',
      lastSyncMessage: 'تم سحب البيانات من الموقع الخارجي بنجاح',
    });

    return res.json({ success: true, data: restoredPayload });
  } catch (err: any) {
    return res.status(502).json({
      success: false,
      error: `تعذر سحب البيانات: ${err?.message || 'خطأ شبكة'}`,
    });
  }
});

// GET /api/backups - List all server-side backup snapshots
app.get('/api/backups', (req, res) => {
  try {
    const backups = listServerBackups();
    return res.json({ success: true, backups });
  } catch (err) {
    console.error('Error fetching backups:', err);
    return res.status(500).json({ success: false, error: 'Failed to list backups' });
  }
});

// POST /api/backups - Create a manual (or safety) backup snapshot on server
app.post('/api/backups', (req, res) => {
  try {
    const { reason = 'manual', label = 'نسخة احتياطية يدوية', data } = req.body || {};
    let sourceData = data;
    if (!sourceData && fs.existsSync(DATA_FILE)) {
      sourceData = JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
    }
    if (!sourceData) {
      return res.status(400).json({ success: false, error: 'No building data available to backup' });
    }
    const allowedReasons: BackupSnapshotMeta['reason'][] = [
      'manual',
      'auto-daily',
      'pre-restore',
      'pre-reset',
    ];
    const safeReason = allowedReasons.includes(reason) ? reason : 'manual';
    const meta = createServerBackupSnapshot(sourceData, safeReason, String(label || 'نسخة احتياطية'));
    if (!meta) {
      return res.status(500).json({ success: false, error: 'Failed to create backup snapshot' });
    }
    return res.json({ success: true, backup: meta });
  } catch (err) {
    console.error('Error creating backup:', err);
    return res.status(500).json({ success: false, error: 'Failed to create backup snapshot' });
  }
});

// GET /api/backups/:id/download - Download a specific server backup snapshot as JSON
app.get('/api/backups/:id/download', (req, res) => {
  try {
    const safeId = sanitizeBackupId(req.params.id);
    if (!safeId) {
      return res.status(400).json({ success: false, error: 'Invalid backup ID' });
    }
    const filename = safeId.endsWith('.json') ? safeId : `${safeId}.json`;
    const fullPath = path.join(BACKUPS_DIR, filename);
    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ success: false, error: 'Backup not found' });
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(fs.readFileSync(fullPath, 'utf-8'));
  } catch (err) {
    console.error('Error downloading backup:', err);
    return res.status(500).json({ success: false, error: 'Failed to download backup' });
  }
});

// POST /api/backups/:id/restore - Restore a server backup snapshot (auto-backing up current data first)
app.post('/api/backups/:id/restore', (req, res) => {
  try {
    const safeId = sanitizeBackupId(req.params.id);
    if (!safeId) {
      return res.status(400).json({ success: false, error: 'Invalid backup ID' });
    }
    const filename = safeId.endsWith('.json') ? safeId : `${safeId}.json`;
    const fullPath = path.join(BACKUPS_DIR, filename);
    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ success: false, error: 'Backup not found' });
    }

    if (fs.existsSync(DATA_FILE)) {
      const currentRaw = fs.readFileSync(DATA_FILE, 'utf-8');
      createServerBackupSnapshot(
        JSON.parse(currentRaw),
        'pre-restore',
        'نسخة أمان تلقائية قبل الاستعادة'
      );
    }

    const snapshotRaw = fs.readFileSync(fullPath, 'utf-8');
    const parsedSnapshot = JSON.parse(snapshotRaw);
    const restoredPayload = {
      ...parsedSnapshot,
      _savedAt: new Date().toISOString(),
    };
    fs.writeFileSync(DATA_FILE, JSON.stringify(restoredPayload, null, 2), 'utf-8');
    return res.json({ success: true, data: restoredPayload });
  } catch (err) {
    console.error('Error restoring backup:', err);
    return res.status(500).json({ success: false, error: 'Failed to restore backup' });
  }
});

// DELETE /api/backups/:id - Delete a specific server backup snapshot
app.delete('/api/backups/:id', (req, res) => {
  try {
    const safeId = sanitizeBackupId(req.params.id);
    if (!safeId) {
      return res.status(400).json({ success: false, error: 'Invalid backup ID' });
    }
    const filename = safeId.endsWith('.json') ? safeId : `${safeId}.json`;
    const fullPath = path.join(BACKUPS_DIR, filename);
    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ success: false, error: 'Backup not found' });
    }
    fs.unlinkSync(fullPath);
    return res.json({ success: true });
  } catch (err) {
    console.error('Error deleting backup:', err);
    return res.status(500).json({ success: false, error: 'Failed to delete backup' });
  }
});

// POST /api/reset-data - Reset data file (creates a pre-reset safety backup first)
app.post('/api/reset-data', (req, res) => {
  try {
    if (fs.existsSync(DATA_FILE)) {
      try {
        const currentRaw = fs.readFileSync(DATA_FILE, 'utf-8');
        createServerBackupSnapshot(
          JSON.parse(currentRaw),
          'pre-reset',
          'نسخة أمان تلقائية قبل إعادة الضبط'
        );
      } catch {
        // Proceed with reset even if pre-reset snapshot fails
      }
      fs.unlinkSync(DATA_FILE);
    }
    return res.json({ success: true, message: 'Server data reset' });
  } catch (err) {
    console.error('Error resetting data:', err);
    return res.status(500).json({ success: false, error: 'Failed to reset server data' });
  }
});

async function startServer() {
  if (fs.existsSync(DATA_FILE)) {
    try {
      const existing = JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
      ensureDailyAutoBackup(existing);
    } catch {
      // Ignore parse error on boot backup check
    }
  }

  const isProduction = process.env.NODE_ENV === 'production';

  if (!isProduction) {
    // Vite middleware for development
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    // Serve static files in production
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on port ${PORT} with persistent disk storage at ${DATA_FILE}`);
  });
}

startServer();
