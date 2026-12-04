import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Download,
  Upload,
  RefreshCw,
  FileSpreadsheet,
  AlertTriangle,
  CheckCircle2,
  HardDrive,
  History,
  Trash2,
  ShieldCheck,
  RotateCcw,
  Plus,
  Copy,
  FileText,
  Globe,
  Link2,
  Send,
} from 'lucide-react';
import { useBuilding, BackupPreviewInfo } from '../context/BuildingContext';
import { getArabicMonthName } from '../utils/arabicNumbers';

interface BackupModalProps {
  onClose: () => void;
}

type BackupTab = 'device' | 'server' | 'external';

export const BackupModal: React.FC<BackupModalProps> = ({ onClose }) => {
  const {
    apartments,
    deposits,
    payments,
    waterLedger,
    generalLedger,
    invoices,
    lastSavedAt,
    selectedYear,
    selectedMonth,
    calculateMonthlyDue,
    getPaymentForApt,
    exportDataJSON,
    importDataJSON,
    inspectBackupJSON,
    resetToInitialData,
    serverBackups,
    refreshServerBackups,
    createServerBackup,
    restoreServerBackup,
    deleteServerBackup,
    externalSyncConfig,
    refreshExternalSyncStatus,
    saveExternalSyncConfig,
    testExternalSyncConnection,
    pushToExternalSite,
    pullFromExternalSite,
  } = useBuilding();

  const [activeTab, setActiveTab] = useState<BackupTab>('device');
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [customBackupLabel, setCustomBackupLabel] = useState('');
  const [pendingRestoreId, setPendingRestoreId] = useState<string | null>(null);
  const [showPasteRestore, setShowPasteRestore] = useState(false);
  const [pastedJsonText, setPastedJsonText] = useState('');
  const [extEndpointUrl, setExtEndpointUrl] = useState('');
  const [extAutoSync, setExtAutoSync] = useState(false);

  // Pending local file import preview
  const [pendingFileImport, setPendingFileImport] = useState<{
    filename: string;
    rawText: string;
    preview: BackupPreviewInfo;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    refreshServerBackups();
    refreshExternalSyncStatus();
  }, []);

  useEffect(() => {
    if (externalSyncConfig) {
      setExtEndpointUrl(externalSyncConfig.endpointUrl || '');
      setExtAutoSync(Boolean(externalSyncConfig.autoSync));
    }
  }, [externalSyncConfig]);

  const formatDateTime = (iso?: string | null) => {
    if (!iso) return 'غير محدد';
    try {
      return new Date(iso).toLocaleString('ar-EG', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  const formatBytes = (bytes: number) => {
    if (!bytes) return '0 KB';
    if (bytes < 1024) return `${bytes} B`;
    return `${(bytes / 1024).toFixed(1)} KB`;
  };

  // Safe file download helper (appends to DOM and delays object URL revocation for browser/iframe compatibility)
  const triggerFileDownload = (filename: string, content: string, mimeType: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }, 2000);
  };

  // Download full JSON backup to user device
  const handleExportJSON = () => {
    const dataStr = exportDataJSON();
    const now = new Date();
    const datePart = now.toISOString().split('T')[0];
    const timePart = now.toTimeString().slice(0, 5).replace(':', '-');
    triggerFileDownload(
      `omda_building_full_backup_${datePart}_${timePart}.json`,
      dataStr,
      'application/json;charset=utf-8'
    );
    setStatusMessage({
      type: 'success',
      text: 'تم تنزيل ملف النسخة الاحتياطية الكاملة (JSON) على جهازك بنجاح — يمكنك الاحتفاظ به وإعادة استرجاعه في أي وقت.',
    });
  };

  // Download full JSON backup directly from server disk
  const handleDownloadFromServer = async (snapshotId?: string, snapshotFilename?: string) => {
    setIsBusy(true);
    try {
      const endpoint = snapshotId
        ? `/api/backups/${encodeURIComponent(snapshotId)}/download`
        : '/api/building-data/download';
      const res = await fetch(endpoint);
      if (!res.ok) {
        throw new Error('Download failed');
      }
      const jsonText = await res.text();
      const datePart = new Date().toISOString().split('T')[0];
      const targetName = snapshotFilename || `omda_building_server_backup_${datePart}.json`;
      triggerFileDownload(targetName, jsonText, 'application/json;charset=utf-8');
      setStatusMessage({
        type: 'success',
        text: `تم تنزيل ملف النسخة الاحتياطية (${targetName}) بنجاح.`,
      });
    } catch {
      // Fallback to exporting from live client state if server file isn't available yet
      handleExportJSON();
    } finally {
      setIsBusy(false);
    }
  };

  // Copy full JSON backup to clipboard
  const handleCopyJSON = async () => {
    try {
      const dataStr = exportDataJSON();
      await navigator.clipboard.writeText(dataStr);
      setStatusMessage({
        type: 'success',
        text: 'تم نسخ كامل بيانات النسخة الاحتياطية (JSON) إلى الحافظة.',
      });
    } catch {
      setStatusMessage({
        type: 'error',
        text: 'تعذر النسخ التلقائي للحافظة، يرجى استخدام زر تنزيل الملف.',
      });
    }
  };

  // Export Subscriptions as CSV (Excel compatible with UTF-8 BOM)
  const handleExportCSV = () => {
    const rows = [
      [
        'رقم الشقة',
        'الدور',
        'اسم الساكن',
        'الهاتف',
        'نوع الاشتراك',
        'حصة المياه',
        'المستحق للشهر',
        'حالة السداد',
        'المسدد',
        'تاريخ السداد',
        'رقم الإيصال',
      ],
    ];

    apartments.forEach((apt) => {
      const due = calculateMonthlyDue(apt, selectedYear, selectedMonth);
      const pay = getPaymentForApt(apt.id, selectedYear, selectedMonth);
      rows.push([
        apt.unitNumber,
        apt.floorName,
        apt.residentName,
        apt.phone || '',
        apt.isFixedSubscription ? 'ثابت 200 ج' : 'قياسي',
        apt.waterShare === 1 ? 'كاملة' : apt.waterShare === 0.5 ? 'نصف حصة' : 'غير مشترك',
        due.toString(),
        pay.isPaid ? 'مسدد' : 'غير مسدد',
        pay.paidAmount.toString(),
        pay.paidDate || '',
        pay.receiptNumber || '',
      ]);
    });

    const csvContent = '\uFEFF' + rows.map((e) => e.map((val) => `"${val}"`).join(',')).join('\n');
    triggerFileDownload(
      `حسابات_عمارة_أولاد_الملك_${selectedYear}_${selectedMonth}.csv`,
      csvContent,
      'text/csv;charset=utf-8;'
    );
  };

  const handleInspectPastedJSON = () => {
    const trimmed = pastedJsonText.trim();
    if (!trimmed) return;
    const preview = inspectBackupJSON(trimmed);
    if (!preview.valid) {
      setStatusMessage({
        type: 'error',
        text: 'النص الملصوق لا يمثل ملف نسخة احتياطية صالح.',
      });
      return;
    }
    setStatusMessage(null);
    setPendingFileImport({
      filename: 'نسخة ملصوقة (JSON)',
      rawText: trimmed,
      preview,
    });
    setShowPasteRestore(false);
    setPastedJsonText('');
  };

  // Handle file selection and preview before restoring
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const preview = inspectBackupJSON(text);
        if (!preview.valid) {
          setPendingFileImport(null);
          setStatusMessage({
            type: 'error',
            text: 'الملف المختار غير صالح أو لا يتطابق مع بنية بيانات التطبيق.',
          });
          return;
        }
        setStatusMessage(null);
        setPendingFileImport({
          filename: file.name,
          rawText: text,
          preview,
        });
      } catch {
        setStatusMessage({
          type: 'error',
          text: 'حدث خطأ أثناء قراءة ملف النسخة الاحتياطية.',
        });
      }
    };
    reader.readAsText(file);
  };

  const handleConfirmFileImport = async () => {
    if (!pendingFileImport) return;
    setIsBusy(true);
    const success = await importDataJSON(pendingFileImport.rawText);
    setIsBusy(false);
    if (success) {
      setPendingFileImport(null);
      setStatusMessage({
        type: 'success',
        text: 'تمت استعادة البيانات من الملف بنجاح، مع حفظ نسخة أمان تلقائية لبياناتك السابقة على الخادم.',
      });
    } else {
      setStatusMessage({
        type: 'error',
        text: 'تعذر استيراد البيانات من الملف.',
      });
    }
  };

  const handleCreateServerSnapshot = async () => {
    setIsBusy(true);
    const ok = await createServerBackup(customBackupLabel.trim() || undefined);
    setIsBusy(false);
    if (ok) {
      setCustomBackupLabel('');
      setStatusMessage({
        type: 'success',
        text: 'تم إنشاء نقطة حفظ احتياطية على الخادم بنجاح.',
      });
    } else {
      setStatusMessage({
        type: 'error',
        text: 'تعذر إنشاء نسخة احتياطية على الخادم.',
      });
    }
  };

  const handleConfirmRestoreSnapshot = async (id: string) => {
    setIsBusy(true);
    const ok = await restoreServerBackup(id);
    setIsBusy(false);
    setPendingRestoreId(null);
    if (ok) {
      setStatusMessage({
        type: 'success',
        text: 'تم استرجاع نقطة الحفظ بنجاح (تم حفظ نسخة أمان من الحالة السابقة قبل الاسترجاع).',
      });
    } else {
      setStatusMessage({
        type: 'error',
        text: 'حدث خطأ أثناء استرجاع النسخة الاحتياطية.',
      });
    }
  };

  const handleDeleteSnapshot = async (id: string) => {
    setIsBusy(true);
    await deleteServerBackup(id);
    setIsBusy(false);
  };

  const handleReset = () => {
    resetToInitialData();
    setIsResetConfirmOpen(false);
    setStatusMessage({
      type: 'success',
      text: 'تمت استعادة البيانات الافتراضية الأصلية، مع حفظ نسخة أمان تلقائية على الخادم.',
    });
  };

  const handleSaveExternalConfig = async () => {
    setIsBusy(true);
    const res = await saveExternalSyncConfig(extEndpointUrl.trim(), extAutoSync);
    setIsBusy(false);
    if (res.ok) {
      setStatusMessage({
        type: 'success',
        text: 'تم حفظ إعدادات الربط مع الموقع الخارجي بنجاح.',
      });
    } else {
      setStatusMessage({
        type: 'error',
        text: res.error || 'تعذر حفظ إعدادات الربط.',
      });
    }
  };

  const handleTestExternalConnection = async () => {
    setIsBusy(true);
    const res = await testExternalSyncConnection(extEndpointUrl.trim());
    setIsBusy(false);
    setStatusMessage({
      type: res.ok ? 'success' : 'error',
      text: res.message,
    });
  };

  const handlePushExternal = async () => {
    setIsBusy(true);
    await saveExternalSyncConfig(extEndpointUrl.trim(), extAutoSync);
    const res = await pushToExternalSite();
    setIsBusy(false);
    setStatusMessage({
      type: res.ok ? 'success' : 'error',
      text: res.message,
    });
  };

  const handlePullExternal = async () => {
    setIsBusy(true);
    await saveExternalSyncConfig(extEndpointUrl.trim(), extAutoSync);
    const res = await pullFromExternalSite();
    setIsBusy(false);
    setStatusMessage({
      type: res.ok ? 'success' : 'error',
      text: res.message,
    });
  };

  const handleCopyText = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setStatusMessage({ type: 'success', text: `تم نسخ ${label} بنجاح.` });
    } catch {
      setStatusMessage({ type: 'error', text: `تعذر النسخ التلقائي لـ ${label}.` });
    }
  };

  const reasonBadge = (reason: string) => {
    switch (reason) {
      case 'auto-daily':
        return { text: 'تلقائية يومية', cls: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-300' };
      case 'pre-restore':
        return { text: 'أمان قبل الاستعادة', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' };
      case 'pre-reset':
        return { text: 'أمان قبل الضبط', cls: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300' };
      default:
        return { text: 'يدوية', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' };
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-2xl w-full p-6 shadow-2xl max-h-[90vh] flex flex-col">
        {/* Modal Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-amber-500" />
            <span>مركز النسخ الاحتياطي واستعادة البيانات</span>
          </h3>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live Data Snapshot Banner */}
        <div className="mt-3 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>
              <strong className="text-slate-900 dark:text-white">{apartments.length}</strong> شقة
            </span>
            <span>·</span>
            <span>
              <strong className="text-slate-900 dark:text-white">{deposits.length}</strong> وديعة
            </span>
            <span>·</span>
            <span>
              <strong className="text-slate-900 dark:text-white">{payments.length}</strong> سجل اشتراك
            </span>
            <span>·</span>
            <span>
              <strong className="text-slate-900 dark:text-white">{waterLedger.length}</strong> حركة مياه
            </span>
            <span>·</span>
            <span>
              <strong className="text-slate-900 dark:text-white">{generalLedger.length}</strong> حركة صندوق عام
            </span>
            <span>·</span>
            <span>
              <strong className="text-slate-900 dark:text-white">{invoices.length}</strong> فاتورة
            </span>
          </div>
          <span className="text-slate-500 dark:text-slate-400">
            آخر حفظ: {formatDateTime(lastSavedAt)}
          </span>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap items-center gap-2 mt-3 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <button
            onClick={() => setActiveTab('device')}
            className={`px-3 py-2 text-xs font-bold border-b-2 transition-colors flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'device'
                ? 'border-amber-500 text-amber-600 dark:text-amber-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            <span>ملف على جهازك (JSON / Excel)</span>
          </button>
          <button
            onClick={() => setActiveTab('server')}
            className={`px-3 py-2 text-xs font-bold border-b-2 transition-colors flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'server'
                ? 'border-amber-500 text-amber-600 dark:text-amber-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>نقاط الحفظ على الخادم ({serverBackups.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('external')}
            className={`px-3 py-2 text-xs font-bold border-b-2 transition-colors flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'external'
                ? 'border-amber-500 text-amber-600 dark:text-amber-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>ربط الموقع الخارجي (API)</span>
          </button>
        </div>

        {/* Status Feedback */}
        {statusMessage && (
          <div
            className={`mt-3 p-3 rounded-xl border text-xs flex items-center gap-2 shrink-0 ${
              statusMessage.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                : 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800'
            }`}
          >
            {statusMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{statusMessage.text}</span>
          </div>
        )}

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto py-4 space-y-4 text-xs">
          {activeTab === 'device' ? (
            <>
              {/* Card 1: Export Full JSON Backup */}
              <div className="p-4 bg-amber-50/70 dark:bg-amber-950/20 rounded-2xl border border-amber-200 dark:border-amber-800/50 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="font-bold text-slate-900 dark:text-white block mb-0.5">
                      تنزيل ملف النسخة الاحتياطية الكاملة (JSON)
                    </span>
                    <p className="text-slate-600 dark:text-slate-400">
                      ملف واحد كامل يشمل جميع الشقق، الودائع، الاشتراكات، صندوق المياه والمواتير، الصندوق العام والإعدادات — جاهز للاسترجاع الكامل في أي وقت.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={handleExportJSON}
                    disabled={isBusy}
                    className="px-4 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-amber-500 dark:hover:bg-amber-600 text-white rounded-xl font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Download className="w-4 h-4" />
                    <span>تنزيل ملف Backup كامل (JSON)</span>
                  </button>
                  <button
                    onClick={() => handleDownloadFromServer()}
                    disabled={isBusy}
                    className="px-3.5 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-xl font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <HardDrive className="w-4 h-4 text-amber-600" />
                    <span>تنزيل من الخادم</span>
                  </button>
                  <button
                    onClick={handleCopyJSON}
                    disabled={isBusy}
                    className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                    title="نسخ كود النسخة الاحتياطية بالكامل"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>نسخ JSON</span>
                  </button>
                </div>
              </div>

              {/* Card 2: Export CSV for Excel */}
              <div className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
                <div>
                  <span className="font-bold text-slate-900 dark:text-white block mb-0.5">
                    تصدير جدول الاشتراكات لإكسل (CSV)
                  </span>
                  <p className="text-slate-500 dark:text-slate-400">
                    تحميل شيت إكسل لشهر {getArabicMonthName(selectedMonth)} {selectedYear} يدعم العربية
                  </p>
                </div>
                <button
                  onClick={handleExportCSV}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>تصدير Excel</span>
                </button>
              </div>

              {/* Card 3: Import JSON */}
              <div className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="font-bold text-slate-900 dark:text-white block mb-0.5">
                      استرجاع البيانات من ملف (JSON)
                    </span>
                    <p className="text-slate-500 dark:text-slate-400">
                      اختيار ملف نسخة احتياطية سابق لمعاينته واسترجاعه بالكامل (تُحفظ نسخة أمان تلقائية قبل الاستبدال)
                    </p>
                  </div>
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileChange}
                    accept=".json,application/json"
                    className="hidden"
                  />
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isBusy}
                      className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Upload className="w-4 h-4" />
                      <span>اختيار ملف Backup</span>
                    </button>
                    <button
                      onClick={() => setShowPasteRestore((v) => !v)}
                      disabled={isBusy}
                      className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                      title="لصق محتوى ملف JSON مباشرة"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>لصق نص</span>
                    </button>
                  </div>
                </div>

                {showPasteRestore && (
                  <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-2">
                    <textarea
                      value={pastedJsonText}
                      onChange={(e) => setPastedJsonText(e.target.value)}
                      rows={4}
                      dir="ltr"
                      placeholder='{"version": 2, "apartments": [...], ...}'
                      className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[11px] font-mono text-slate-800 dark:text-slate-200 focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        onClick={() => {
                          setShowPasteRestore(false);
                          setPastedJsonText('');
                        }}
                        className="px-3 py-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-slate-700 dark:text-slate-300 cursor-pointer"
                      >
                        إلغاء
                      </button>
                      <button
                        onClick={handleInspectPastedJSON}
                        className="px-3 py-1 bg-blue-600 text-white rounded-lg font-bold cursor-pointer"
                      >
                        فحص ومعاينة النص
                      </button>
                    </div>
                  </div>
                )}

                {/* File Preview Confirmation */}
                {pendingFileImport && (
                  <div className="p-3.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-blue-900 dark:text-blue-200">
                        معاينة الملف: {pendingFileImport.filename}
                      </span>
                      {pendingFileImport.preview.exportedAt && (
                        <span className="text-[11px] text-blue-700 dark:text-blue-300">
                          بتاريخ: {formatDateTime(pendingFileImport.preview.exportedAt)}
                        </span>
                      )}
                    </div>
                    {pendingFileImport.preview.counts && (
                      <div className="grid grid-cols-3 gap-2 text-[11px] text-slate-700 dark:text-slate-300">
                        <div className="bg-white dark:bg-slate-900/70 px-2.5 py-1.5 rounded-lg">
                          الشقق: <strong>{pendingFileImport.preview.counts.apartments}</strong>
                        </div>
                        <div className="bg-white dark:bg-slate-900/70 px-2.5 py-1.5 rounded-lg">
                          الودائع: <strong>{pendingFileImport.preview.counts.deposits}</strong>
                        </div>
                        <div className="bg-white dark:bg-slate-900/70 px-2.5 py-1.5 rounded-lg">
                          الاشتراكات: <strong>{pendingFileImport.preview.counts.payments}</strong>
                        </div>
                        <div className="bg-white dark:bg-slate-900/70 px-2.5 py-1.5 rounded-lg">
                          حركات المياه: <strong>{pendingFileImport.preview.counts.waterLedger}</strong>
                        </div>
                        <div className="bg-white dark:bg-slate-900/70 px-2.5 py-1.5 rounded-lg">
                          تقييمات المياه: <strong>{pendingFileImport.preview.counts.waterAssessments}</strong>
                        </div>
                        <div className="bg-white dark:bg-slate-900/70 px-2.5 py-1.5 rounded-lg">
                          الصندوق العام: <strong>{pendingFileImport.preview.counts.generalLedger}</strong>
                        </div>
                        {typeof pendingFileImport.preview.counts.invoices === 'number' && (
                          <div className="bg-white dark:bg-slate-900/70 px-2.5 py-1.5 rounded-lg">
                            الفواتير: <strong>{pendingFileImport.preview.counts.invoices}</strong>
                          </div>
                        )}
                      </div>
                    )}
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        onClick={() => setPendingFileImport(null)}
                        className="px-3 py-1.5 bg-white dark:bg-slate-800 rounded-lg font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
                      >
                        إلغاء
                      </button>
                      <button
                        onClick={handleConfirmFileImport}
                        disabled={isBusy}
                        className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold cursor-pointer disabled:opacity-50"
                      >
                        {isBusy ? 'جاري الاستعادة...' : 'تأكيد استعادة البيانات'}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Card 4: Reset to Initial Default */}
              <div className="p-4 bg-rose-50/50 dark:bg-rose-950/20 rounded-2xl border border-rose-200 dark:border-rose-900/40 flex items-center justify-between gap-3">
                <div>
                  <span className="font-bold text-rose-900 dark:text-rose-300 block mb-0.5">
                    إعادة ضبط البيانات الأصلية
                  </span>
                  <p className="text-slate-500 dark:text-slate-400">
                    استعادة جدول الـ 21 شقة والشهادات الأربعة الأساسية (يتم حفظ نسخة أمان قبل الضبط)
                  </p>
                </div>
                <button
                  onClick={() => setIsResetConfirmOpen(true)}
                  className="px-3 py-2 bg-rose-100 hover:bg-rose-200 dark:bg-rose-900/60 text-rose-800 dark:text-rose-200 rounded-xl font-bold flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>إعادة تعيين</span>
                </button>
              </div>

              {isResetConfirmOpen && (
                <div className="p-3 bg-rose-100 dark:bg-rose-950/80 border border-rose-300 rounded-xl text-xs text-rose-900 dark:text-rose-200 space-y-2">
                  <div className="flex items-center gap-2 font-bold">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>هل أنت متأكد من رغبتك في استعادة البيانات الأصلية؟</span>
                  </div>
                  <p className="text-[11px] leading-relaxed">
                    سيتم إنشاء نقطة أمان تلقائية على الخادم لبياناتك الحالية ثم استعادة البيانات الافتراضية.
                  </p>
                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      onClick={() => setIsResetConfirmOpen(false)}
                      className="px-3 py-1 bg-white dark:bg-slate-800 rounded-lg font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      تراجع
                    </button>
                    <button
                      onClick={handleReset}
                      className="px-3 py-1 bg-rose-600 text-white rounded-lg font-bold cursor-pointer"
                    >
                      نعم، استعد البيانات الأصلية
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : activeTab === 'server' ? (
            <>
              {/* Create New Server Snapshot */}
              <div className="p-4 bg-amber-50/70 dark:bg-amber-950/20 rounded-2xl border border-amber-200 dark:border-amber-800/50 space-y-2.5">
                <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                  <HardDrive className="w-4 h-4 text-amber-600" />
                  <span>إنشاء نقطة حفظ احتياطية على الخادم</span>
                </div>
                <p className="text-slate-600 dark:text-slate-400 text-[11px]">
                  يحفظ الخادم تلقائياً نسخة يومية، بالإضافة لنسخ أمان قبل أي استعادة أو إعادة ضبط (بحد أقصى 30 نقطة حفظ).
                </p>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={customBackupLabel}
                    onChange={(e) => setCustomBackupLabel(e.target.value)}
                    placeholder="وصف اختياري للنسخة (مثلاً: بعد تحصيل شهر مارس)"
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                  />
                  <button
                    onClick={handleCreateServerSnapshot}
                    disabled={isBusy}
                    className="px-3.5 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-bold flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-4 h-4" />
                    <span>حفظ نقطة الآن</span>
                  </button>
                </div>
              </div>

              {/* Snapshots List */}
              {serverBackups.length === 0 ? (
                <div className="p-8 text-center text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-700 rounded-2xl">
                  لا توجد نقاط حفظ مسجلة على الخادم بعد. اضغط على «حفظ نقطة الآن» لإنشاء أول نسخة.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {serverBackups.map((snap) => {
                    const badge = reasonBadge(snap.reason);
                    const isConfirming = pendingRestoreId === snap.id;
                    return (
                      <div
                        key={snap.id}
                        className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 space-y-2"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-slate-900 dark:text-white">
                                {snap.label}
                              </span>
                              <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${badge.cls}`}>
                                {badge.text}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                              <span>{formatDateTime(snap.createdAt)}</span>
                              <span>·</span>
                              <span>{formatBytes(snap.sizeBytes)}</span>
                              <span>·</span>
                              <span>{snap.counts.payments} اشتراك</span>
                              <span>·</span>
                              <span>{snap.counts.generalLedger} صندوق عام</span>
                              <span>·</span>
                              <span>{snap.counts.waterLedger} مياه</span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              onClick={() => handleDownloadFromServer(snap.id, snap.filename)}
                              disabled={isBusy}
                              className="px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-lg font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              title="تنزيل هذه النسخة كملف JSON"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>تنزيل</span>
                            </button>
                            <button
                              onClick={() => setPendingRestoreId(isConfirming ? null : snap.id)}
                              disabled={isBusy}
                              className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>استرجاع</span>
                            </button>
                            <button
                              onClick={() => handleDeleteSnapshot(snap.id)}
                              disabled={isBusy}
                              className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg cursor-pointer disabled:opacity-50"
                              title="حذف نقطة الحفظ"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {isConfirming && (
                          <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 flex items-center justify-between gap-2 text-[11px]">
                            <span className="text-blue-900 dark:text-blue-200 font-medium">
                              تأكيد استرجاع هذه النسخة؟ (سيتم حفظ نسخة أمان من البيانات الحالية أولاً)
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                onClick={() => setPendingRestoreId(null)}
                                className="px-2.5 py-1 bg-white dark:bg-slate-800 rounded-lg text-slate-700 dark:text-slate-300 cursor-pointer"
                              >
                                إلغاء
                              </button>
                              <button
                                onClick={() => handleConfirmRestoreSnapshot(snap.id)}
                                disabled={isBusy}
                                className="px-2.5 py-1 bg-blue-600 text-white rounded-lg font-bold cursor-pointer disabled:opacity-50"
                              >
                                نعم، استرجع الآن
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            <div className="space-y-4">
              {/* Public Read-Only API Feed for External Websites */}
              <div className="p-4 bg-cyan-50/70 dark:bg-cyan-950/20 rounded-2xl border border-cyan-200 dark:border-cyan-800/50 space-y-2.5">
                <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                  <Link2 className="w-4 h-4 text-cyan-600" />
                  <span>روابط القراءة المباشرة لموقعك الخارجي (للعرض فقط - View Only)</span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  يمكن لموقعك الخارجي جلب بيانات العمارة والملخص المالي لحظياً عبر طلب GET (بصلاحية عرض فقط بدون أرقام هواتف أو إمكانية تعديل):
                </p>

                {externalSyncConfig && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 bg-white dark:bg-slate-900 p-2 rounded-xl border border-cyan-200/80 dark:border-cyan-900/60">
                      <span className="text-[10px] font-bold text-cyan-700 dark:text-cyan-400 shrink-0">
                        البيانات الكاملة:
                      </span>
                      <code dir="ltr" className="text-[11px] font-mono text-slate-800 dark:text-slate-200 truncate flex-1">
                        {externalSyncConfig.publicReadEndpoint}
                      </code>
                      <button
                        onClick={() => handleCopyText(externalSyncConfig.publicReadEndpoint, 'رابط البيانات الكاملة')}
                        className="px-2 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <Copy className="w-3 h-3" />
                        <span>نسخ</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2 bg-white dark:bg-slate-900 p-2 rounded-xl border border-cyan-200/80 dark:border-cyan-900/60">
                      <span className="text-[10px] font-bold text-cyan-700 dark:text-cyan-400 shrink-0">
                        الملخص المالي:
                      </span>
                      <code dir="ltr" className="text-[11px] font-mono text-slate-800 dark:text-slate-200 truncate flex-1">
                        {externalSyncConfig.publicSummaryEndpoint}
                      </code>
                      <button
                        onClick={() => handleCopyText(externalSyncConfig.publicSummaryEndpoint, 'رابط الملخص المالي')}
                        className="px-2 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <Copy className="w-3 h-3" />
                        <span>نسخ</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Outbound / Inbound Sync to External Website API / Webhook */}
              <div className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                    <Globe className="w-4 h-4 text-amber-500" />
                    <span>إرسال واستقبال البيانات مع API موقعك الخارجي</span>
                  </div>
                  {externalSyncConfig?.hasEnvApiKey && (
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                      مفتاح الحماية (Bearer) مفعّل بالخادم
                    </span>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    رابط استقبال/إرسال البيانات في الموقع الخارجي (Endpoint / Webhook URL)
                  </label>
                  <input
                    type="url"
                    dir="ltr"
                    value={extEndpointUrl}
                    onChange={(e) => setExtEndpointUrl(e.target.value)}
                    placeholder="https://your-website.com/api/building-data"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-mono focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                  />
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    لإضافة توكن حماية (Bearer Token) عند الاتصال بموقعك الخارجي، يتم تعريفه في متغيرات البيئة بالخادم باسم <code dir="ltr" className="font-mono">EXTERNAL_SITE_API_KEY</code>.
                  </p>
                </div>

                <label className="flex items-center gap-2 cursor-pointer select-none pt-1">
                  <input
                    type="checkbox"
                    checked={extAutoSync}
                    onChange={(e) => setExtAutoSync(e.target.checked)}
                    className="w-4 h-4 rounded text-amber-500 focus:ring-amber-500"
                  />
                  <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
                    مزامنة تلقائية وإرسال التعديلات للموقع الخارجي فور أي حفظ أو تعديل
                  </span>
                </label>

                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <button
                    onClick={handleSaveExternalConfig}
                    disabled={isBusy}
                    className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 text-white rounded-xl font-bold cursor-pointer disabled:opacity-50"
                  >
                    حفظ الإعدادات
                  </button>
                  <button
                    onClick={handleTestExternalConnection}
                    disabled={isBusy || !extEndpointUrl.trim()}
                    className="px-3.5 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-xl font-semibold cursor-pointer disabled:opacity-50"
                  >
                    اختبار الاتصال
                  </button>
                  <button
                    onClick={handlePushExternal}
                    disabled={isBusy || !extEndpointUrl.trim()}
                    className="px-3.5 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>إرسال التعديلات للموقع (Push)</span>
                  </button>
                  <button
                    onClick={handlePullExternal}
                    disabled={isBusy || !extEndpointUrl.trim()}
                    className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>سحب البيانات من الموقع (Pull)</span>
                  </button>
                </div>

                {externalSyncConfig?.lastSyncMessage && (
                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={
                        externalSyncConfig.lastSyncStatus === 'success'
                          ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                          : externalSyncConfig.lastSyncStatus === 'error'
                          ? 'text-rose-700 dark:text-rose-400 font-semibold'
                          : 'text-slate-600 dark:text-slate-300'
                      }
                    >
                      الحالة: {externalSyncConfig.lastSyncMessage}
                    </span>
                    {externalSyncConfig.lastSyncedAt && (
                      <span className="text-slate-500">
                        آخر مزامنة: {formatDateTime(externalSyncConfig.lastSyncedAt)}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end pt-3 border-t border-slate-100 dark:border-slate-800 shrink-0">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
};
