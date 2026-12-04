import { createClient, SupabaseClient } from '@supabase/supabase-js';

/**
 * إعدادات الاتصال بقاعدة بيانات Supabase
 * تقرأ القيم من متغيرات البيئة (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY) إن وُجدت،
 * كما يتولى الخادم أيضاً الاتصال المباشر بـ Supabase عبر SUPABASE_URL و SUPABASE_ANON_KEY.
 */
const envUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const envAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';
const envTable = (import.meta.env.VITE_SUPABASE_TABLE as string | undefined)?.trim() || 'building_records';

export const SUPABASE_TABLE = envTable;

function isValidSupabaseUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const isClientSupabaseConfigured = Boolean(
  envUrl && isValidSupabaseUrl(envUrl) && envAnonKey
);

export const supabase: SupabaseClient | null = isClientSupabaseConfigured
  ? createClient(envUrl, envAnonKey, {
      auth: {
        persistSession: false,
      },
    })
  : null;

export interface SupabaseRecordRow {
  id: string;
  record_type: string;
  title?: string | null;
  amount?: number | null;
  entry_date?: string | null;
  notes?: string | null;
  payload?: Record<string, unknown> | null;
  created_at?: string;
  updated_at?: string;
}

/**
 * تحويل أخطاء Supabase / PostgREST إلى رسائل عربية واضحة للمستخدم دون كشف تفاصيل داخلية
 */
export function translateSupabaseError(error: unknown, fallback = 'حدث خطأ أثناء الاتصال بقاعدة البيانات'): string {
  const errObj = (error && typeof error === 'object' ? error : {}) as {
    code?: string;
    message?: string;
    details?: string;
    hint?: string;
    status?: number;
  };

  const code = String(errObj.code || '');
  const msg = String(errObj.message || '');
  const status = Number(errObj.status || 0);

  if (code === '42501' || status === 401 || status === 403 || /permission denied|row-level security|JWT/i.test(msg)) {
    return 'تعذر تنفيذ العملية في Supabase بسبب مشكلة في الصلاحيات أو سياسات الأمان (RLS). تأكد من صلاحيات الجدول ومفتاح الوصول (Anon Key).';
  }

  if (code === '42P01' || code === 'PGRST205' || /relation .* does not exist|Could not find the table/i.test(msg)) {
    return `الجدول المحدد غير موجود في قاعدة بيانات Supabase. تأكد من إنشاء الجدول (${SUPABASE_TABLE}) وتشغيل ملف schema.sql.`;
  }

  if (code === 'PGRST204' || /column .* does not exist|Could not find the .* column/i.test(msg)) {
    return 'بعض الأعمدة المطلوبة غير مطابقة لهيكل الجدول في Supabase. يرجى مراجعة أسماء الأعمدة في الجدول.';
  }

  if (/Failed to fetch|NetworkError|fetch failed|ENOTFOUND|ETIMEDOUT|timeout/i.test(msg)) {
    return 'تعذر الاتصال بخادم Supabase. يرجى التحقق من اتصال الإنترنت وصحة رابط المشروع (Project URL).';
  }

  if (msg) {
    return `${fallback}: ${msg}`;
  }

  return fallback;
}

export async function fetchRowsFromClientSupabase(tableName: string = SUPABASE_TABLE): Promise<SupabaseRecordRow[]> {
  if (!supabase) {
    throw new Error('لم يتم تهيئة إعدادات Supabase في بيئة المتصفح.');
  }
  const { data, error } = await supabase
    .from(tableName)
    .select('*')
    .order('updated_at', { ascending: false });

  if (error) {
    throw new Error(translateSupabaseError(error, 'فشل جلب السجلات من Supabase'));
  }

  return (data || []) as SupabaseRecordRow[];
}

export async function upsertRowsToClientSupabase(
  rows: SupabaseRecordRow[],
  tableName: string = SUPABASE_TABLE
): Promise<void> {
  if (!supabase) {
    throw new Error('لم يتم تهيئة إعدادات Supabase في بيئة المتصفح.');
  }
  if (!rows.length) return;

  const { error } = await supabase
    .from(tableName)
    .upsert(rows, { onConflict: 'id' });

  if (error) {
    throw new Error(translateSupabaseError(error, 'فشل حفظ البيانات في Supabase'));
  }
}

export async function deleteRowFromClientSupabase(
  id: string,
  tableName: string = SUPABASE_TABLE
): Promise<void> {
  if (!supabase) {
    throw new Error('لم يتم تهيئة إعدادات Supabase في بيئة المتصفح.');
  }

  const { error } = await supabase
    .from(tableName)
    .delete()
    .eq('id', id);

  if (error) {
    throw new Error(translateSupabaseError(error, 'فشل حذف السجل من Supabase'));
  }
}
