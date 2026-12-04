import React from 'react';
import {
  Building2,
  Calendar,
  Layers,
  Banknote,
  Droplet,
  Wallet,
  Users,
  Bell,
  Download,
  ShieldCheck,
  FileText,
  HardDrive,
  CheckCircle2,
  RefreshCw,
  Save,
  Receipt,
  Database,
  AlertTriangle,
} from 'lucide-react';
import { useBuilding } from '../context/BuildingContext';
import { getArabicMonthName } from '../utils/arabicNumbers';

export type ActiveTab = 'overview' | 'subscriptions' | 'deposits' | 'water' | 'general' | 'invoices' | 'apartments' | 'reports';

interface HeaderProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  onOpenBackupModal: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  onOpenBackupModal,
}) => {
  const {
    settings,
    apartments,
    invoices,
    getPaymentForApt,
    urgentDepositAlerts,
    selectedYear,
    selectedMonth,
    setSelectedYear,
    setSelectedMonth,
    syncStatus,
    dbLoading,
    isMutating,
    supabaseStatus,
    refreshFromDatabase,
    saveToServerNow,
  } = useBuilding();

  const unpaidSubscriptionsCount = apartments.filter(
    (apt) => !getPaymentForApt(apt.id, selectedYear, selectedMonth).isPaid
  ).length;

  const unpaidInvoicesCount = invoices.filter((inv) => inv.status !== 'paid').length;

  const [isManualSaving, setIsManualSaving] = React.useState(false);

  const handleManualSave = async () => {
    setIsManualSaving(true);
    await saveToServerNow();
    setTimeout(() => setIsManualSaving(false), 1000);
  };

  const years = [2025, 2026, 2027, 2028, 2029];
  const months = Array.from({ length: 12 }, (_, i) => i + 1);

  return (
    <header className="no-print bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 sticky top-0 z-30 shadow-xs">
      {/* Top Bar Zone 1, 2, 3 conforming to Top Bar Contract */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-6 h-16">
          {/* Zone 1: Single text wordmark */}
          <div className="flex items-center gap-3 shrink-0">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h1
                style={{ color: '#140f2b' }}
                className="text-base sm:text-lg font-bold tracking-tight whitespace-nowrap"
              >
                {settings.buildingName}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[200px] sm:max-w-xs">
                {settings.address}
              </p>
            </div>
          </div>

          {/* Zone 2: Navigation Links */}
          <nav className="hidden lg:flex items-center gap-1">
            <button
              onClick={() => setActiveTab('overview')}
              className={`px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                activeTab === 'overview'
                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-bold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Layers className="w-4 h-4" />
              <span>نظرة عامة</span>
            </button>

            <button
              onClick={() => setActiveTab('subscriptions')}
              className={`px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                activeTab === 'subscriptions'
                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-bold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Calendar className="w-4 h-4" />
              <span>الاشتراكات الشهرية</span>
              {unpaidSubscriptionsCount > 0 && (
                <span
                  className="w-2 h-2 rounded-full bg-amber-500"
                  title={`يوجد ${unpaidSubscriptionsCount} شقة لم تسدد اشتراك الشهر`}
                />
              )}
            </button>

            <button
              onClick={() => setActiveTab('deposits')}
              className={`relative px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                activeTab === 'deposits'
                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-bold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Banknote className="w-4 h-4" />
              <span>الودائع البنكية</span>
              {urgentDepositAlerts.length > 0 && (
                <span className="w-2 h-2 rounded-full bg-rose-500" title="تنبيه استحقاق وديعة" />
              )}
            </button>

            <button
              onClick={() => setActiveTab('water')}
              className={`px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                activeTab === 'water'
                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-bold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Droplet className="w-4 h-4 text-cyan-600" />
              <span>حساب المياه والمواتير</span>
            </button>

            <button
              onClick={() => setActiveTab('general')}
              className={`px-2.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                activeTab === 'general'
                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-bold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Wallet className="w-4 h-4" />
              <span>الصندوق العام</span>
            </button>

            <button
              onClick={() => setActiveTab('invoices')}
              className={`px-2.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                activeTab === 'invoices'
                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-bold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Receipt className="w-4 h-4 text-amber-600" />
              <span>سجل الفواتير</span>
              {unpaidInvoicesCount > 0 && (
                <span
                  className="w-2 h-2 rounded-full bg-amber-500"
                  title={`يوجد ${unpaidInvoicesCount} فاتورة غير مسددة`}
                />
              )}
            </button>

            <button
              onClick={() => setActiveTab('apartments')}
              className={`px-2.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                activeTab === 'apartments'
                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-bold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>السكان والشقق</span>
            </button>

            <button
              onClick={() => setActiveTab('reports')}
              className={`px-2.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                activeTab === 'reports'
                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-bold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <FileText className="w-4 h-4 text-cyan-600" />
              <span>التقارير المالية</span>
            </button>
          </nav>

          {/* Zone 3: 1 Primary Action + Quick Month Context */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Quick Month / Year Picker */}
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg text-xs">
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                className="bg-transparent text-slate-800 dark:text-slate-200 font-medium py-1 px-1.5 rounded focus:outline-hidden cursor-pointer"
                title="تغيير شهر العرض"
              >
                {months.map((m) => (
                  <option key={m} value={m} className="bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200">
                    {getArabicMonthName(m)}
                  </option>
                ))}
              </select>
              <span className="text-slate-400">/</span>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="bg-transparent text-slate-800 dark:text-slate-200 font-medium py-1 px-1 rounded focus:outline-hidden cursor-pointer"
                title="تغيير سنة العرض"
              >
                {years.map((y) => (
                  <option key={y} value={y} className="bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200">
                    {y}
                  </option>
                ))}
              </select>
            </div>

            {/* Database / Server Persistence Status Pill */}
            <div
              className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                syncStatus === 'synced' && (!supabaseStatus.configured || supabaseStatus.connected)
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                  : syncStatus === 'saving' || isManualSaving || isMutating
                  ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800'
                  : syncStatus === 'loading' || dbLoading
                  ? 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300'
                  : 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800'
              }`}
              title={
                supabaseStatus.configured
                  ? `قاعدة البيانات الأساسية: Supabase (${supabaseStatus.tableName})`
                  : 'بيانات التطبيق تُحفظ بصورة دائمة على سيرفر العمارة ولن تضيع عند إغلاق المتصفح'
              }
            >
              {syncStatus === 'loading' || dbLoading ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 text-slate-500 animate-spin shrink-0" />
                  <span className="text-[11px]">
                    {supabaseStatus.configured ? 'تحميل من Supabase...' : 'تحميل...'}
                  </span>
                </>
              ) : syncStatus === 'saving' || isManualSaving || isMutating ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 text-amber-600 animate-spin shrink-0" />
                  <span className="text-[11px]">جاري الحفظ...</span>
                </>
              ) : syncStatus === 'synced' && (!supabaseStatus.configured || supabaseStatus.connected) ? (
                <>
                  {supabaseStatus.configured ? (
                    <Database className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  )}
                  <span className="text-[11px]">
                    {supabaseStatus.configured ? 'متصل بـ Supabase' : 'محفوظ بالسيرفر'}
                  </span>
                </>
              ) : (
                <>
                  {supabaseStatus.configured ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                  ) : (
                    <HardDrive className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                  )}
                  <span className="text-[11px]">
                    {supabaseStatus.configured ? 'خطأ في Supabase' : 'حفظ محلي'}
                  </span>
                </>
              )}
            </div>

            {supabaseStatus.configured && (
              <button
                onClick={() => void refreshFromDatabase()}
                disabled={dbLoading || isMutating}
                className="p-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-lg transition-colors shrink-0 cursor-pointer disabled:opacity-50"
                title="تحديث وجلب السجلات من Supabase"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${dbLoading ? 'animate-spin' : ''}`} />
              </button>
            )}

            {/* Manual Save / Sync Button */}
            <button
              onClick={handleManualSave}
              disabled={isManualSaving || syncStatus === 'saving' || isMutating}
              className="px-2.5 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              title={
                supabaseStatus.configured
                  ? 'مزامنة وحفظ فوري لجميع السجلات في Supabase'
                  : 'حفظ فوري لقاعدة البيانات على قرص السيرفر'
              }
            >
              <Save className="w-3.5 h-3.5" />
              <span className="hidden md:inline">
                {supabaseStatus.configured ? 'مزامنة Supabase' : 'حفظ بالسيرفر'}
              </span>
            </button>

            {/* Backup / Export Button */}
            <button
              onClick={onOpenBackupModal}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
              title="نسخ احتياطي وتصدير البيانات"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">نسخ احتياطي</span>
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Navigation bar */}
      <div className="lg:hidden flex items-center overflow-x-auto px-4 py-2 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 gap-1 scrollbar-none">
        <button
          onClick={() => setActiveTab('overview')}
          className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
            activeTab === 'overview'
              ? 'bg-amber-500 text-white font-bold'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          نظرة عامة
        </button>
        <button
          onClick={() => setActiveTab('subscriptions')}
          className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
            activeTab === 'subscriptions'
              ? 'bg-amber-500 text-white font-bold'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          الاشتراكات
        </button>
        <button
          onClick={() => setActiveTab('deposits')}
          className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap relative ${
            activeTab === 'deposits'
              ? 'bg-amber-500 text-white font-bold'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          الودائع
          {urgentDepositAlerts.length > 0 && (
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500 inline-block mr-1" />
          )}
        </button>
        <button
          onClick={() => setActiveTab('water')}
          className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
            activeTab === 'water'
              ? 'bg-amber-500 text-white font-bold'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          المياه والمواتير
        </button>
        <button
          onClick={() => setActiveTab('general')}
          className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
            activeTab === 'general'
              ? 'bg-amber-500 text-white font-bold'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          الصندوق العام
        </button>
        <button
          onClick={() => setActiveTab('invoices')}
          className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap relative ${
            activeTab === 'invoices'
              ? 'bg-amber-500 text-white font-bold'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          سجل الفواتير
          {unpaidInvoicesCount > 0 && (
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500 inline-block mr-1" />
          )}
        </button>
        <button
          onClick={() => setActiveTab('apartments')}
          className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
            activeTab === 'apartments'
              ? 'bg-amber-500 text-white font-bold'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          السكان (21 شقة)
        </button>
        <button
          onClick={() => setActiveTab('reports')}
          className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap flex items-center gap-1 ${
            activeTab === 'reports'
              ? 'bg-cyan-700 text-white font-bold'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          <span>التقارير المالية</span>
        </button>
      </div>
    </header>
  );
};
