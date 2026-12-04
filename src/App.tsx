import React, { useState } from 'react';
import { AlertCircle, Database, Loader2, RefreshCw, Upload, X } from 'lucide-react';
import { BuildingProvider, useBuilding } from './context/BuildingContext';
import { Header, ActiveTab } from './components/Header';
import { DashboardOverview } from './components/DashboardOverview';
import { SubscriptionsManager } from './components/SubscriptionsManager';
import { DepositsManager } from './components/DepositsManager';
import { WaterLedgerManager } from './components/WaterLedgerManager';
import { GeneralLedgerManager } from './components/GeneralLedgerManager';
import { InvoicesManager } from './components/InvoicesManager';
import { ApartmentsManager } from './components/ApartmentsManager';
import { ReportsManager, ReportType } from './components/ReportsManager';
import { PaymentReceiptModal } from './components/PaymentReceiptModal';
import { ApartmentStatementModal } from './components/ApartmentStatementModal';
import { CustomPaymentModal } from './components/CustomPaymentModal';
import { BackupModal } from './components/BackupModal';

const AppContent: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [selectedReportType, setSelectedReportType] = useState<ReportType>('monthly_summary');

  // Modals state
  const [receiptAptId, setReceiptAptId] = useState<string | null>(null);
  const [statementAptId, setStatementAptId] = useState<string | null>(null);
  const [customPayAptId, setCustomPayAptId] = useState<string | null>(null);
  const [isBackupModalOpen, setIsBackupModalOpen] = useState(false);
  const [dismissedSetupNotice, setDismissedSetupNotice] = useState(false);

  const {
    settings,
    dbLoading,
    isMutating,
    dbError,
    clearDbError,
    supabaseStatus,
    refreshFromDatabase,
    seedInitialDataToSupabase,
  } = useBuilding();

  const handleRenewDeposit = (depositId: string) => {
    setActiveTab('deposits');
  };

  const handleOpenReport = (reportType: ReportType) => {
    setSelectedReportType(reportType);
    setActiveTab('reports');
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Top Bar Header */}
      <Header
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenBackupModal={() => setIsBackupModalOpen(true)}
      />

      {/* Main Content Area */}
      <main
        className={`flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 ${
          receiptAptId || statementAptId ? 'no-print' : ''
        }`}
      >
        {/* Loading state while fetching from Supabase / primary DB */}
        {dbLoading && (
          <div className="no-print mb-4 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 flex items-center gap-3 text-sm text-amber-900 dark:text-amber-200">
            <Loader2 className="w-4 h-4 animate-spin text-amber-600 shrink-0" />
            <span className="font-medium">
              {supabaseStatus.configured
                ? `جاري جلب السجلات من قاعدة بيانات Supabase (${supabaseStatus.tableName})...`
                : 'جاري تحميل البيانات المحفوظة من الخادم...'}
            </span>
          </div>
        )}

        {/* Clear, non-breaking Arabic error banner if connection or permissions fail */}
        {dbError && (
          <div
            role="alert"
            className="no-print mb-4 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm text-rose-900 dark:text-rose-200"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">تعذر إتمام العملية في قاعدة البيانات</p>
                <p className="text-xs text-rose-700 dark:text-rose-300 mt-0.5">{dbError}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void refreshFromDatabase()}
                disabled={dbLoading}
                className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${dbLoading ? 'animate-spin' : ''}`} />
                <span>إعادة المحاولة</span>
              </button>
              <button
                type="button"
                onClick={clearDbError}
                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-100 dark:hover:bg-rose-900/50 cursor-pointer"
                title="إغلاق التنبيه"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Helpful notice when Supabase table is connected but currently empty */}
        {!dbLoading &&
          !dbError &&
          supabaseStatus.configured &&
          supabaseStatus.connected &&
          supabaseStatus.rowCount === 0 && (
            <div className="no-print mb-4 rounded-xl border border-cyan-200 dark:border-cyan-800 bg-cyan-50 dark:bg-cyan-950/30 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm text-cyan-900 dark:text-cyan-200">
              <div className="flex items-center gap-2.5">
                <Database className="w-4 h-4 text-cyan-600 shrink-0" />
                <span className="text-xs sm:text-sm font-medium">
                  جدول Supabase ({supabaseStatus.tableName}) متصل وفارغ حالياً. يمكنك رفع البيانات الأولية إليه أو البدء بإضافة سجلات جديدة.
                </span>
              </div>
              <button
                type="button"
                onClick={() => void seedInitialDataToSupabase()}
                disabled={isMutating}
                className="px-3 py-1.5 rounded-lg bg-cyan-700 hover:bg-cyan-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>رفع البيانات الحالية إلى Supabase</span>
              </button>
            </div>
          )}

        {/* Subtle notice when Supabase env vars are not set yet */}
        {!dbLoading && !supabaseStatus.configured && !dismissedSetupNotice && (
          <div className="no-print mb-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                لتفعيل الربط المباشر مع Supabase: أضف{' '}
                <code className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono">
                  SUPABASE_URL
                </code>{' '}
                و{' '}
                <code className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono">
                  SUPABASE_ANON_KEY
                </code>{' '}
                و{' '}
                <code className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono">
                  SUPABASE_TABLE
                </code>{' '}
                في إعدادات البيئة (Secrets) ونفّذ ملف{' '}
                <code className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono">
                  supabase/schema.sql
                </code>
                .
              </span>
            </div>
            <button
              type="button"
              onClick={() => setDismissedSetupNotice(true)}
              className="p-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 cursor-pointer shrink-0"
              title="إخفاء"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {activeTab === 'overview' && (
          <DashboardOverview
            setActiveTab={setActiveTab}
            onRenewDeposit={handleRenewDeposit}
            onOpenReceiptModalForApt={(aptId) => setReceiptAptId(aptId)}
            onOpenReport={handleOpenReport}
          />
        )}

        {activeTab === 'subscriptions' && (
          <SubscriptionsManager
            onOpenReceiptModalForApt={(aptId) => setReceiptAptId(aptId)}
            onOpenStatementModalForApt={(aptId) => setStatementAptId(aptId)}
            onRecordCustomPayment={(aptId) => setCustomPayAptId(aptId)}
          />
        )}

        {activeTab === 'deposits' && <DepositsManager />}

        {activeTab === 'water' && <WaterLedgerManager />}

        {activeTab === 'general' && (
          <GeneralLedgerManager onOpenAnnualReport={() => handleOpenReport('annual_general_fund')} />
        )}

        {activeTab === 'invoices' && <InvoicesManager />}

        {activeTab === 'apartments' && (
          <ApartmentsManager
            onOpenReceiptModalForApt={(aptId) => setReceiptAptId(aptId)}
            onOpenStatementModalForApt={(aptId) => setStatementAptId(aptId)}
          />
        )}

        {activeTab === 'reports' && <ReportsManager initialReport={selectedReportType} />}
      </main>

      {/* Footer */}
      <footer className="no-print border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-6 mt-12 text-xs text-slate-500 text-center">
        <div className="max-w-7xl mx-auto px-4 space-y-1">
          <p className="font-bold text-slate-700 dark:text-slate-300">
            {settings.buildingName} - {settings.address}
          </p>
          <p>
            7 طوابق متكررة · 21 شقة سكنية · منظومة محاسبية معتمدة لحسابات الاشتراكات وصندوق المياه والودائع البنكية
          </p>
        </div>
      </footer>

      {/* Modals */}
      {receiptAptId && (
        <PaymentReceiptModal
          aptId={receiptAptId}
          onClose={() => setReceiptAptId(null)}
        />
      )}

      {statementAptId && (
        <ApartmentStatementModal
          aptId={statementAptId}
          onClose={() => setStatementAptId(null)}
        />
      )}

      {customPayAptId && (
        <CustomPaymentModal
          aptId={customPayAptId}
          onClose={() => setCustomPayAptId(null)}
          onPaymentSuccess={() => {
            setReceiptAptId(customPayAptId);
            setCustomPayAptId(null);
          }}
        />
      )}

      {isBackupModalOpen && (
        <BackupModal onClose={() => setIsBackupModalOpen(false)} />
      )}
    </div>
  );
};

export default function App() {
  return (
    <BuildingProvider>
      <AppContent />
    </BuildingProvider>
  );
}
