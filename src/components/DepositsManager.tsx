import React, { useState } from 'react';
import {
  Banknote,
  Plus,
  AlertTriangle,
  RotateCw,
  Edit,
  Trash2,
  Calendar,
  Building,
  CheckCircle2,
  Users,
  TrendingUp,
  Percent,
  Clock,
  Info,
} from 'lucide-react';
import { useBuilding } from '../context/BuildingContext';
import { Deposit, Apartment } from '../types/building';
import { formatCurrency, checkDepositMaturity } from '../utils/arabicNumbers';

interface DepositsManagerProps {
  onRenewDepositModalOpen?: (depositId: string) => void;
}

export const DepositsManager: React.FC<DepositsManagerProps> = () => {
  const {
    apartments,
    deposits,
    generalLedger,
    generalTotalDepositYieldsIncome,
    addDeposit,
    updateDeposit,
    deleteDeposit,
    renewDeposit,
    syncDepositYieldsToLedger,
    totalDepositsPrincipal,
    totalDepositsMonthlyYield,
    getApartmentMonthlyDepositYield,
  } = useBuilding();

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingDeposit, setEditingDeposit] = useState<Deposit | null>(null);
  const [renewingDeposit, setRenewingDeposit] = useState<Deposit | null>(null);
  const [depositToDelete, setDepositToDelete] = useState<Deposit | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  // Form state for Add/Edit
  const [formData, setFormData] = useState<{
    name: string;
    principal: number;
    annualRate: number;
    isVariableRate: boolean;
    issueDate: string;
    maturityDate: string;
    bankName: string;
    branch: string;
    participantScope: 'all' | 'custom' | 'specific_resident';
    participantAptIds: string[];
    specificResidentName: string;
    creditedToGeneralFund: boolean;
    notes: string;
  }>({
    name: '',
    principal: 10000,
    annualRate: 16,
    isVariableRate: false,
    issueDate: new Date().toISOString().split('T')[0],
    maturityDate: '2029-01-01',
    bankName: 'البنك الأهلي المصري',
    branch: 'فرع شمال القاهرة',
    participantScope: 'all',
    participantAptIds: apartments.map((a) => a.id),
    specificResidentName: '',
    creditedToGeneralFund: true,
    notes: '',
  });

  // Renewal modal form state
  const [renewalDate, setRenewalDate] = useState('');
  const [renewalRate, setRenewalRate] = useState<number>(16);
  const [renewalPrincipal, setRenewalPrincipal] = useState<number>(0);

  // Check alerts
  const depositsWithStatus = deposits.map((d) => ({
    deposit: d,
    status: checkDepositMaturity(d.maturityDate),
  }));

  const urgentAlerts = depositsWithStatus.filter(
    (item) => item.status.isUrgentAlert || item.status.isMatured
  );

  // Open Add Modal
  const handleOpenAdd = () => {
    setEditingDeposit(null);
    setFormData({
      name: '',
      principal: 50000,
      annualRate: 16,
      isVariableRate: false,
      issueDate: new Date().toISOString().split('T')[0],
      maturityDate: '2029-01-01',
      bankName: 'البنك الأهلي المصري',
      branch: 'فرع شمال القاهرة',
      participantScope: 'all',
      participantAptIds: apartments.map((a) => a.id),
      specificResidentName: '',
      creditedToGeneralFund: true,
      notes: '',
    });
    setIsAddModalOpen(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (dep: Deposit) => {
    setEditingDeposit(dep);
    setFormData({
      name: dep.name,
      principal: dep.principal,
      annualRate: dep.annualRate,
      isVariableRate: dep.isVariableRate,
      issueDate: dep.issueDate,
      maturityDate: dep.maturityDate,
      bankName: dep.bankName,
      branch: dep.branch,
      participantScope: dep.participantScope,
      participantAptIds: dep.participantAptIds,
      specificResidentName: dep.specificResidentName || '',
      creditedToGeneralFund: dep.creditedToGeneralFund !== false,
      notes: dep.notes || '',
    });
    setIsAddModalOpen(true);
  };

  // Open Renewal Modal
  const handleOpenRenew = (dep: Deposit) => {
    setRenewingDeposit(dep);
    // Suggest 3 years forward from current maturity
    const currMaturity = new Date(dep.maturityDate);
    currMaturity.setFullYear(currMaturity.getFullYear() + 3);
    setRenewalDate(currMaturity.toISOString().split('T')[0]);
    setRenewalRate(dep.annualRate);
    setRenewalPrincipal(dep.principal);
  };

  // Submit Add / Edit
  const handleSubmitDeposit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingDeposit) {
      updateDeposit({
        ...editingDeposit,
        ...formData,
      });
    } else {
      addDeposit({
        ...formData,
        payoutFrequency: 'monthly',
        payoutDelayDays: 30,
        status: 'active',
      });
    }
    setIsAddModalOpen(false);
  };

  // Submit Renewal
  const handleSubmitRenewal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!renewingDeposit) return;
    renewDeposit(renewingDeposit.id, renewalDate, renewalRate, renewalPrincipal);
    setRenewingDeposit(null);
  };

  // Toggle participant apartment checkbox
  const handleToggleApt = (aptId: string) => {
    setFormData((prev) => {
      const exists = prev.participantAptIds.includes(aptId);
      const nextIds = exists
        ? prev.participantAptIds.filter((id) => id !== aptId)
        : [...prev.participantAptIds, aptId];
      return { ...prev, participantAptIds: nextIds };
    });
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Banknote className="w-5 h-5 text-emerald-500" />
              <span>إدارة الودائع والشهادات البنكية وعوائدها</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              متابعة الشهادات الاستثمارية، احتساب العائد الشهري، وتنبيهات التجديد قبل شهر من تاريخ الانتهاء
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              onClick={() => {
                const count = syncDepositYieldsToLedger(true);
                setSyncMessage(`تم تحديث ومزامنة ${count} دفعة عائد وديعة في وارد الصندوق العام`);
                setTimeout(() => setSyncMessage(null), 4000);
              }}
              className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5 text-emerald-600" />
              <span>مزامنة العوائد مع الصندوق العام</span>
            </button>

            <button
              onClick={handleOpenAdd}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold flex items-center gap-2 shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة وديعة / شهادة جديدة</span>
            </button>
          </div>
        </div>

        {syncMessage && (
          <div className="mt-3 p-2.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2 font-semibold">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{syncMessage}</span>
          </div>
        )}

        {/* Global Deposit Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-5 pt-4 border-t border-slate-100 dark:border-slate-800">
          <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-xl">
            <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1">
              إجمالي أصول الودائع القائمة
            </span>
            <span className="text-xl font-black text-slate-900 dark:text-white tabular-nums font-mono">
              {formatCurrency(totalDepositsPrincipal)}
            </span>
          </div>

          <div className="bg-emerald-50 dark:bg-emerald-950/30 p-3.5 rounded-xl border border-emerald-100 dark:border-emerald-800/40">
            <span className="text-xs text-emerald-800 dark:text-emerald-300 block mb-1">
              إجمالي العائد الشهري المحقق
            </span>
            <span className="text-xl font-black text-emerald-700 dark:text-emerald-400 tabular-nums font-mono">
              {formatCurrency(totalDepositsMonthlyYield)}
            </span>
          </div>

          <div className="bg-cyan-50 dark:bg-cyan-950/30 p-3.5 rounded-xl border border-cyan-100 dark:border-cyan-800/40">
            <span className="text-xs text-cyan-800 dark:text-cyan-300 block mb-1">
              المرحل فعلياً لوارد الصندوق العام
            </span>
            <span className="text-xl font-black text-cyan-800 dark:text-cyan-300 tabular-nums font-mono">
              {formatCurrency(generalTotalDepositYieldsIncome)}
            </span>
          </div>

          <div className="bg-amber-50 dark:bg-amber-950/30 p-3.5 rounded-xl border border-amber-100 dark:border-amber-800/40">
            <span className="text-xs text-amber-800 dark:text-amber-300 block mb-1">
              حالة التنبيهات والتجديد
            </span>
            <span className="text-sm font-bold text-amber-900 dark:text-amber-200">
              {urgentAlerts.length > 0
                ? `${urgentAlerts.length} شهادات تستحق التجديد عاجلاً`
                : 'جميع الشهادات سارية ومستقرة'}
            </span>
          </div>
        </div>
      </div>

      {/* Prominent Deposit Expiration Alert Notice */}
      {urgentAlerts.length > 0 && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-950 dark:text-amber-200 space-y-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
            <h3 className="text-sm font-bold">
              تنبيه هام قبل انتهاء الوديعة بشهر: يلزم التجديد لدى البنك الأهلي المصري
            </h3>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            الشهادات التالية متبقي على انتهاء مدتها أقل من 30 يوماً أو انتهت وتستحق الصرف أو التجديد الفوري. اضغط على زر تجديد لتسجيل تاريخ الاستحقاق الجديد ومعدل الفائدة المحدث.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            {urgentAlerts.map(({ deposit, status }) => (
              <div
                key={deposit.id}
                className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-amber-200 dark:border-amber-700/60 flex items-center justify-between"
              >
                <div>
                  <div className="font-bold text-xs text-slate-900 dark:text-white">{deposit.name}</div>
                  <div className="text-[11px] text-rose-600 dark:text-rose-400 font-semibold mt-0.5">
                    {status.statusText}
                  </div>
                </div>
                <button
                  onClick={() => handleOpenRenew(deposit)}
                  className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold transition-colors"
                >
                  تجديد الوديعة
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Deposits Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {deposits.map((dep) => {
          const status = checkDepositMaturity(dep.maturityDate);
          const monthlyYield = (dep.principal * (dep.annualRate / 100)) / 12;
          const participantCount =
            dep.participantScope === 'specific_resident'
              ? 1
              : dep.participantScope === 'all'
              ? apartments.length
              : dep.participantAptIds.length;
          const sharePerApt = participantCount > 0 ? monthlyYield / participantCount : 0;

          return (
            <div
              key={dep.id}
              className={`bg-white dark:bg-slate-900 border rounded-2xl p-5 shadow-xs transition-all relative ${
                status.isUrgentAlert
                  ? 'border-amber-400 dark:border-amber-600/80 ring-1 ring-amber-400/30'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              {/* Header of Deposit Card */}
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 block mb-0.5">
                    {dep.bankName} - {dep.branch}
                  </span>
                  <h3 className="font-bold text-base text-slate-900 dark:text-white">
                    {dep.name}
                  </h3>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => handleOpenRenew(dep)}
                    className="p-1.5 text-slate-500 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors"
                    title="تجديد مدة الوديعة"
                  >
                    <RotateCw className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleOpenEdit(dep)}
                    className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                    title="تعديل بيانات الوديعة"
                  >
                    <Edit className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setDepositToDelete(dep)}
                    className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                    title="حذف الوديعة"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Deposit Key Numbers */}
              <div className="grid grid-cols-2 gap-3 my-4">
                <div className="bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl">
                  <span className="text-xs text-slate-500 block">قيمة الوديعة (الأصل)</span>
                  <span className="text-lg font-black text-slate-900 dark:text-white tabular-nums font-mono">
                    {dep.principal.toLocaleString()} ج
                  </span>
                </div>

                <div className="bg-emerald-50 dark:bg-emerald-950/30 p-3 rounded-xl border border-emerald-100 dark:border-emerald-800/40">
                  <span className="text-xs text-emerald-800 dark:text-emerald-300 block">العائد الشهري</span>
                  <span className="text-lg font-black text-emerald-700 dark:text-emerald-400 tabular-nums font-mono">
                    {monthlyYield.toLocaleString('ar-EG', { maximumFractionDigits: 2 })} ج
                  </span>
                </div>
              </div>

              {/* Deposit Details Table */}
              <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-400">معدل الفائدة السنوي:</span>
                  <span className="font-bold text-slate-900 dark:text-white font-mono">
                    {dep.annualRate}% {dep.isVariableRate ? '(فائدة متغيرة)' : '(فائدة ثابتة)'}
                  </span>
                </div>

                <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-400">تاريخ الإصدار:</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200 font-mono">
                    {dep.issueDate}
                  </span>
                </div>

                <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-400">تاريخ الانتهاء / الاستحقاق:</span>
                  <span className="font-bold text-slate-900 dark:text-white font-mono">
                    {dep.maturityDate}
                  </span>
                </div>

                <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-400">المستفيدون / المشتركون:</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {dep.participantScope === 'specific_resident'
                      ? dep.specificResidentName || 'مينا نظمي'
                      : dep.participantScope === 'all'
                      ? 'جميع الشقق (21 شقة)'
                      : `17 شقة (${dep.participantAptIds.length} شقة)`}
                  </span>
                </div>

                <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-400">نصيب الشقة شهرياً:</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400 font-mono">
                    {sharePerApt.toLocaleString('ar-EG', { maximumFractionDigits: 2 })} ج/شهر
                  </span>
                </div>

                {(() => {
                  const creditedToLedger = generalLedger
                    .filter(
                      (item) =>
                        item.type === 'income' &&
                        item.category === 'deposit_return' &&
                        (item.depositId === dep.id ||
                          item.id.startsWith(`gl-dep-yield-${dep.id}-`))
                    )
                    .reduce((sum, item) => sum + item.amount, 0);
                  const isIncludedInGeneral = dep.creditedToGeneralFund !== false;
                  return (
                    <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-slate-400">المرحل لوارد الصندوق العام:</span>
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-mono font-bold ${
                            isIncludedInGeneral
                              ? 'text-cyan-700 dark:text-cyan-300'
                              : 'text-slate-400'
                          }`}
                        >
                          {isIncludedInGeneral ? formatCurrency(creditedToLedger) : 'مستثناة'}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateDeposit({
                              ...dep,
                              creditedToGeneralFund: !isIncludedInGeneral,
                            })
                          }
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold cursor-pointer transition-colors ${
                            isIncludedInGeneral
                              ? 'bg-cyan-50 text-cyan-800 hover:bg-cyan-100 border border-cyan-200 dark:bg-cyan-950/40 dark:text-cyan-300 dark:border-cyan-800'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                          title="تبديل إضافة عوائد هذه الشهادة تلقائياً إلى وارد الصندوق العام"
                        >
                          {isIncludedInGeneral ? 'تُضاف للصندوق ✓' : 'استثناء من الصندوق'}
                        </button>
                      </div>
                    </div>
                  );
                })()}

                {dep.notes && (
                  <p className="text-[11px] text-slate-500 pt-1 leading-relaxed">
                    {dep.notes}
                  </p>
                )}
              </div>

              {/* Status Badge & Quick Renew Action */}
              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <span className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${status.badgeClass}`}>
                  {status.statusText}
                </span>

                <button
                  onClick={() => handleOpenRenew(dep)}
                  className="text-xs text-amber-700 dark:text-amber-400 hover:text-amber-800 font-bold flex items-center gap-1"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>تجديد الشهادة</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Yield Distribution Matrix Per Apartment */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-emerald-500" />
              <span>كشف توزيع عوائد الودائع الشهرية المستحقة لكل شقة</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              يبين هذا الجدول حصة كل شقة من عوائد شهادات الاستثمار البنكية المودعة شهرياً
            </p>
          </div>
        </div>

        <div className="overflow-x-auto mt-4">
          {(() => {
            const activeDeposits = deposits.filter((d) => d.status !== 'liquidated');
            return (
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 font-semibold border-b border-slate-200 dark:border-slate-700">
                  <tr>
                    <th className="py-2.5 px-3">رقم الشقة</th>
                    <th className="py-2.5 px-3">الساكن</th>
                    <th className="py-2.5 px-3">الدور</th>
                    {activeDeposits.map((dep) => (
                      <th key={dep.id} className="py-2.5 px-3">
                        شهادة {Math.round(dep.principal / 1000)} ألف ({dep.annualRate}%)
                      </th>
                    ))}
                    <th className="py-2.5 px-3 font-bold text-emerald-700 dark:text-emerald-400">
                      إجمالي العائد الشهري
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {apartments.map((apt) => {
                    const yieldInfo = getApartmentMonthlyDepositYield(apt.id);
                    return (
                      <tr key={apt.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-900 dark:text-white">
                          شقة {apt.unitNumber}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-800 dark:text-slate-200">
                          {apt.residentName}
                        </td>
                        <td className="py-2.5 px-3 text-slate-500">{apt.floorName}</td>
                        {activeDeposits.map((dep) => {
                          const monthlyTotal = (dep.principal * (dep.annualRate / 100)) / 12;
                          let share = 0;
                          if (dep.participantScope === 'specific_resident') {
                            share = dep.participantAptIds.includes(apt.id) ? monthlyTotal : 0;
                          } else if (dep.participantScope === 'all') {
                            const count =
                              dep.participantAptIds.length > 0
                                ? dep.participantAptIds.length
                                : apartments.length;
                            if (
                              count > 0 &&
                              (dep.participantAptIds.includes(apt.id) ||
                                dep.participantAptIds.length === 0)
                            ) {
                              share = monthlyTotal / count;
                            }
                          } else if (dep.participantAptIds.includes(apt.id)) {
                            share = monthlyTotal / (dep.participantAptIds.length || 1);
                          }

                          return (
                            <td key={dep.id} className="py-2.5 px-3 font-mono tabular-nums">
                              {share > 0 ? (
                                <span
                                  className={
                                    dep.participantScope === 'specific_resident'
                                      ? 'font-bold text-amber-600'
                                      : ''
                                  }
                                >
                                  {share.toFixed(2)} ج
                                </span>
                              ) : (
                                <span className="text-slate-300">-</span>
                              )}
                            </td>
                          );
                        })}
                        <td className="py-2.5 px-3 font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                          {yieldInfo.totalMonthlyYield.toFixed(2)} ج.م
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            );
          })()}
        </div>
      </div>

      {/* Modal: Add or Edit Deposit */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-xl w-full p-6 shadow-2xl my-8">
            <h3 className="text-base font-bold text-slate-900 dark:text-white mb-4">
              {editingDeposit ? 'تعديل بيانات الوديعة / الشهادة' : 'إضافة وديعة بنكية جديدة'}
            </h3>

            <form onSubmit={handleSubmitDeposit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  اسم الشهادة أو الوديعة:
                </label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="مثال: شهادة البنك الأهلي المصري 3 سنوات"
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    مبلغ الوديعة (الأصل بالجنيه):
                  </label>
                  <input
                    type="number"
                    value={formData.principal}
                    onChange={(e) => setFormData({ ...formData, principal: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    نسبة الفائدة السنوية (%):
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={formData.annualRate}
                    onChange={(e) => setFormData({ ...formData, annualRate: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
                    required
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="isVariable"
                  checked={formData.isVariableRate}
                  onChange={(e) => setFormData({ ...formData, isVariableRate: e.target.checked })}
                  className="rounded text-amber-600 focus:ring-0"
                />
                <label htmlFor="isVariable" className="text-xs text-slate-700 dark:text-slate-300">
                  فائدة متغيرة (تتغير حسب البنك المركزي)
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    تاريخ الإصدار:
                  </label>
                  <input
                    type="date"
                    value={formData.issueDate}
                    onChange={(e) => setFormData({ ...formData, issueDate: e.target.value })}
                    className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    تاريخ الاستحقاق (تنبيه قبل شهر):
                  </label>
                  <input
                    type="date"
                    value={formData.maturityDate}
                    onChange={(e) => setFormData({ ...formData, maturityDate: e.target.value })}
                    className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    اسم البنك:
                  </label>
                  <input
                    type="text"
                    value={formData.bankName}
                    onChange={(e) => setFormData({ ...formData, bankName: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    الفرع:
                  </label>
                  <input
                    type="text"
                    value={formData.branch}
                    onChange={(e) => setFormData({ ...formData, branch: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  نطاق المشتركين:
                </label>
                <select
                  value={formData.participantScope}
                  onChange={(e) => {
                    const scope = e.target.value as 'all' | 'custom' | 'specific_resident';
                    setFormData((prev) => ({
                      ...prev,
                      participantScope: scope,
                      participantAptIds:
                        scope === 'all'
                          ? apartments.map((a) => a.id)
                          : prev.participantAptIds,
                    }));
                  }}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden cursor-pointer"
                >
                  <option value="all">جميع الشقق بالكامل (21 شقة)</option>
                  <option value="custom">شقق محددة (مثل الـ 17 شقة)</option>
                  <option value="specific_resident">ساكن محدد حصراً</option>
                </select>
              </div>

              {formData.participantScope === 'specific_resident' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    اسم الساكن والشقة المستحقة:
                  </label>
                  <input
                    type="text"
                    value={formData.specificResidentName}
                    onChange={(e) => setFormData({ ...formData, specificResidentName: e.target.value })}
                    placeholder="مثال: أ/ مينا نظمي (شقة 603)"
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl"
                  />
                </div>
              )}

              {formData.participantScope === 'custom' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    اختر الشقق المشتركة ({formData.participantAptIds.length} شقة مختارة):
                  </label>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-36 overflow-y-auto p-2 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
                    {apartments.map((apt) => (
                      <label key={apt.id} className="flex items-center gap-1.5 text-[11px] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={formData.participantAptIds.includes(apt.id)}
                          onChange={() => handleToggleApt(apt.id)}
                          className="rounded text-emerald-600"
                        />
                        <span>{apt.unitNumber} - {apt.residentName.split(' ')[0]}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2 p-2.5 bg-cyan-50/70 dark:bg-cyan-950/30 rounded-xl border border-cyan-200 dark:border-cyan-800">
                <input
                  type="checkbox"
                  id="creditedToGeneralFund"
                  checked={formData.creditedToGeneralFund}
                  onChange={(e) =>
                    setFormData({ ...formData, creditedToGeneralFund: e.target.checked })
                  }
                  className="rounded text-cyan-600 focus:ring-0"
                />
                <label
                  htmlFor="creditedToGeneralFund"
                  className="text-xs font-semibold text-cyan-950 dark:text-cyan-200 cursor-pointer"
                >
                  إضافة العائد الدوري تلقائياً إلى وارد الصندوق العام للعمارة
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  ملاحظات إضافية:
                </label>
                <textarea
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  rows={2}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs"
                >
                  {editingDeposit ? 'حفظ التعديلات' : 'إضافة الوديعة'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Renew Deposit */}
      {renewingDeposit && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl">
            <div className="flex items-center gap-2 mb-2">
              <RotateCw className="w-5 h-5 text-amber-500" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                تجديد مدة الوديعة البنكية
              </h3>
            </div>
            <p className="text-xs text-slate-500 mb-4">
              {renewingDeposit.name} · تاريخ الانتهاء الحالي: {renewingDeposit.maturityDate}
            </p>

            <form onSubmit={handleSubmitRenewal} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  تاريخ الاستحقاق الجديد بعد التجديد:
                </label>
                <input
                  type="date"
                  value={renewalDate}
                  onChange={(e) => setRenewalDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  نسبة الفائدة الجديدة (%):
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={renewalRate}
                  onChange={(e) => setRenewalRate(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  مبلغ أصل الوديعة (في حال زيادة أو خفض المبلغ):
                </label>
                <input
                  type="number"
                  value={renewalPrincipal}
                  onChange={(e) => setRenewalPrincipal(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setRenewingDeposit(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-xl shadow-xs"
                >
                  تأكيد التجديد
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* In-App Delete Confirmation Modal */}
      {depositToDelete && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-sm w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="p-2 bg-rose-100 dark:bg-rose-950/60 rounded-xl">
                <Trash2 className="w-5 h-5" />
              </div>
              <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                تأكيد حذف الوديعة
              </h4>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              هل أنت متأكد من حذف وديعة{' '}
              <span className="font-bold text-slate-900 dark:text-white">"{depositToDelete.name}"</span>{' '}
              بقيمة{' '}
              <span className="font-bold font-mono text-rose-600">
                {depositToDelete.principal.toLocaleString()} ج
              </span>
              ؟
            </p>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                onClick={() => setDepositToDelete(null)}
                className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
              >
                إلغاء
              </button>
              <button
                onClick={() => {
                  deleteDeposit(depositToDelete.id);
                  setDepositToDelete(null);
                }}
                className="px-4 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
              >
                تأكيد الحذف
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
