import React, { useState } from 'react';
import {
  Search,
  Filter,
  CheckCircle,
  XCircle,
  Receipt,
  FileText,
  DollarSign,
  Info,
  Calendar,
  CheckCheck,
  Edit2,
} from 'lucide-react';
import { useBuilding } from '../context/BuildingContext';
import { Apartment } from '../types/building';
import { formatCurrency, getArabicMonthName } from '../utils/arabicNumbers';

interface SubscriptionsManagerProps {
  onOpenReceiptModalForApt: (aptId: string) => void;
  onOpenStatementModalForApt: (aptId: string) => void;
  onRecordCustomPayment: (aptId: string) => void;
}

export const SubscriptionsManager: React.FC<SubscriptionsManagerProps> = ({
  onOpenReceiptModalForApt,
  onOpenStatementModalForApt,
  onRecordCustomPayment,
}) => {
  const {
    apartments,
    selectedYear,
    selectedMonth,
    setSelectedYear,
    setSelectedMonth,
    calculateMonthlyDue,
    getPaymentForApt,
    togglePaymentStatus,
    updateApartment,
  } = useBuilding();

  const [searchQuery, setSearchQuery] = useState('');
  const [filterFloor, setFilterFloor] = useState<number | 'all'>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'paid' | 'unpaid'>('all');
  const [editingOverrideApt, setEditingOverrideApt] = useState<Apartment | null>(null);
  const [overrideValue, setOverrideValue] = useState<string>('');

  const years = [2025, 2026, 2027, 2028, 2029];
  const months = Array.from({ length: 12 }, (_, i) => i + 1);

  // Filter apartments
  const filteredApartments = apartments.filter((apt) => {
    const matchesSearch =
      apt.residentName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      apt.unitNumber.includes(searchQuery) ||
      apt.floorName.includes(searchQuery);

    const matchesFloor = filterFloor === 'all' || apt.floor === filterFloor;

    const payment = getPaymentForApt(apt.id, selectedYear, selectedMonth);
    const matchesStatus =
      filterStatus === 'all' ||
      (filterStatus === 'paid' && payment.isPaid) ||
      (filterStatus === 'unpaid' && !payment.isPaid);

    return matchesSearch && matchesFloor && matchesStatus;
  });

  // Calculate totals
  let totalDue = 0;
  let totalCollected = 0;
  let paidCount = 0;

  apartments.forEach((apt) => {
    const due = calculateMonthlyDue(apt, selectedYear, selectedMonth);
    const pay = getPaymentForApt(apt.id, selectedYear, selectedMonth);
    totalDue += due;
    if (pay.isPaid) {
      totalCollected += pay.paidAmount || due;
      paidCount++;
    } else if (pay.paidAmount > 0) {
      totalCollected += pay.paidAmount;
    }
  });

  const remaining = Math.max(0, totalDue - totalCollected);

  // Handle saving monthly fee override
  const handleSaveOverride = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOverrideApt) return;
    const val = parseFloat(overrideValue);
    if (isNaN(val) || val < 0) return;

    const key = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}`;
    const newOverrides = { ...(editingOverrideApt.customMonthlySubOverride || {}), [key]: val };
    updateApartment({
      ...editingOverrideApt,
      customMonthlySubOverride: newOverrides,
    });
    setEditingOverrideApt(null);
  };

  return (
    <div className="space-y-6">
      {/* Top Header & Year/Month Controls */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Calendar className="w-5 h-5 text-amber-500" />
              <span>جدول الاشتراكات الشهرية وتحصيل السكان</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              عرض ومتابعة سداد الاشتراكات الشهرية لجميع الشقق والوحدات (21 شقة)
            </p>
          </div>

          {/* Month / Year Selector Buttons */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1.5 rounded-xl text-xs font-semibold">
              <span className="text-slate-500 px-2">الشهر:</span>
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-bold focus:outline-hidden cursor-pointer"
              >
                {months.map((m) => (
                  <option key={m} value={m}>
                    {getArabicMonthName(m)} ({m})
                  </option>
                ))}
              </select>

              <span className="text-slate-500 px-2">السنة:</span>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-bold focus:outline-hidden cursor-pointer"
              >
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Rule reminder notice banner */}
        <div className="mt-4 p-3.5 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-xl text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
          <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
          <div className="leading-relaxed">
            <span className="font-bold">قاعدة الاشتراكات المطبقة:</span>{' '}
            عدد 4 شقق تدفع <span className="font-bold underline">200 ج ثابتاً</span> (عصام فتحي 702، محسن ابو فيلو 103، د/احمد محمد 101، د/سمير 501).{' '}
            باقي الـ 17 شقة تدفع{' '}
            <span className="font-bold underline">
              {selectedYear === 2026 && (selectedMonth === 1 || selectedMonth === 2)
                ? '293.75 ج (يناير وفبراير 2026)'
                : '150 ج (بداية من مارس 2026)'}
            </span>
            . يمكنك تخصيص المبلغ لأي شقة بالضغط على زر تعديل القيمة.
          </div>
        </div>

        {/* Month Stats Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 pt-4 border-t border-slate-100 dark:border-slate-800">
          <div className="bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl">
            <span className="text-xs text-slate-500 dark:text-slate-400 block">إجمالي المطلوب</span>
            <span className="text-base font-bold text-slate-900 dark:text-white tabular-nums">
              {formatCurrency(totalDue)}
            </span>
          </div>

          <div className="bg-emerald-50 dark:bg-emerald-950/30 p-3 rounded-xl border border-emerald-100 dark:border-emerald-800/40">
            <span className="text-xs text-emerald-800 dark:text-emerald-300 block">تم تحصيله</span>
            <span className="text-base font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
              {formatCurrency(totalCollected)}
            </span>
          </div>

          <div className="bg-rose-50 dark:bg-rose-950/30 p-3 rounded-xl border border-rose-100 dark:border-rose-800/40">
            <span className="text-xs text-rose-800 dark:text-rose-300 block">المتبقي</span>
            <span className="text-base font-bold text-rose-700 dark:text-rose-400 tabular-nums">
              {formatCurrency(remaining)}
            </span>
          </div>

          <div className="bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl">
            <span className="text-xs text-slate-500 dark:text-slate-400 block">حالة التحصيل</span>
            <span className="text-base font-bold text-slate-800 dark:text-slate-200 tabular-nums">
              {paidCount} من {apartments.length} شقة ({totalDue > 0 ? Math.round((totalCollected / totalDue) * 100) : 0}%)
            </span>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="بحث بالاسم أو رقم الشقة..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-3 pr-9 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-hidden focus:border-amber-500 text-slate-900 dark:text-white"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
          {/* Status filter buttons */}
          <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs shrink-0">
            <button
              onClick={() => setFilterStatus('all')}
              className={`px-3 py-1 rounded-lg font-medium transition-colors ${
                filterStatus === 'all'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs font-bold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              الكل ({apartments.length})
            </button>
            <button
              onClick={() => setFilterStatus('paid')}
              className={`px-3 py-1 rounded-lg font-medium transition-colors ${
                filterStatus === 'paid'
                  ? 'bg-white dark:bg-slate-900 text-emerald-600 shadow-xs font-bold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              مسدد ({paidCount})
            </button>
            <button
              onClick={() => setFilterStatus('unpaid')}
              className={`px-3 py-1 rounded-lg font-medium transition-colors ${
                filterStatus === 'unpaid'
                  ? 'bg-white dark:bg-slate-900 text-rose-600 shadow-xs font-bold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              غير مسدد ({apartments.length - paidCount})
            </button>
          </div>

          {/* Floor Filter */}
          <select
            value={filterFloor}
            onChange={(e) => setFilterFloor(e.target.value === 'all' ? 'all' : Number(e.target.value))}
            className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 px-3 py-2 rounded-xl focus:outline-hidden cursor-pointer shrink-0 font-medium"
          >
            <option value="all">كل الأدوار (7 أدوار)</option>
            <option value={1}>الدور الأول</option>
            <option value={2}>الدور الثاني</option>
            <option value={3}>الدور الثالث</option>
            <option value={4}>الدور الرابع</option>
            <option value={5}>الدور الخامس</option>
            <option value={6}>الدور السادس</option>
            <option value={7}>الدور السابع</option>
          </select>
        </div>
      </div>

      {/* Apartments Subscriptions Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 font-semibold border-b border-slate-200 dark:border-slate-700/60">
              <tr>
                <th className="py-3 px-4">رقم الشقة</th>
                <th className="py-3 px-4">الدور</th>
                <th className="py-3 px-4">اسم الساكن</th>
                <th className="py-3 px-4">نوع الاشتراك</th>
                <th className="py-3 px-4">المبلغ المستحق</th>
                <th className="py-3 px-4">حالة السداد</th>
                <th className="py-3 px-4">تاريخ ورقم الإيصال</th>
                <th className="py-3 px-4 text-center">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-normal">
              {filteredApartments.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    لا توجد شقق مطابقة لخيارات البحث
                  </td>
                </tr>
              ) : (
                filteredApartments.map((apt) => {
                  const payment = getPaymentForApt(apt.id, selectedYear, selectedMonth);
                  const due = calculateMonthlyDue(apt, selectedYear, selectedMonth);

                  return (
                    <tr
                      key={apt.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      {/* Unit Number */}
                      <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white">
                        شقة {apt.unitNumber}
                      </td>

                      {/* Floor Name */}
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                        {apt.floorName}
                      </td>

                      {/* Resident Name */}
                      <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">
                        <div className="flex items-center gap-1.5">
                          <span>{apt.residentName}</span>
                          {apt.waterShare === 0.5 && (
                            <span className="text-[10px] text-cyan-600 font-normal">
                              (نصف اشتراك مياه)
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Subscription Type */}
                      <td className="py-3 px-4">
                        {apt.isFixedSubscription ? (
                          <span className="inline-flex items-center text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                            ثابت 200 ج
                          </span>
                        ) : (
                          <span className="inline-flex items-center text-[11px] text-slate-500 dark:text-slate-400">
                            قياسي
                          </span>
                        )}
                      </td>

                      {/* Due Amount with edit button */}
                      <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                        <div className="flex items-center gap-1.5">
                          <span>{formatCurrency(due)}</span>
                          <button
                            onClick={() => {
                              setEditingOverrideApt(apt);
                              setOverrideValue(due.toString());
                            }}
                            className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded"
                            title="تعديل قيمة الاشتراك لهذا الشهر فقط"
                          >
                            <Edit2 className="w-3 h-3" />
                          </button>
                        </div>
                      </td>

                      {/* Payment Status Toggle */}
                      <td className="py-3 px-4">
                        <button
                          onClick={() => togglePaymentStatus(apt.id, selectedYear, selectedMonth)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            payment.isPaid
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                              : 'bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800'
                          }`}
                          title="اضغط للتبديل بين مسدد وغير مسدد"
                        >
                          {payment.isPaid ? (
                            <>
                              <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                              <span>تم السداد</span>
                            </>
                          ) : (
                            <>
                              <XCircle className="w-3.5 h-3.5 text-rose-600" />
                              <span>غير مسدد</span>
                            </>
                          )}
                        </button>
                      </td>

                      {/* Date & Receipt */}
                      <td className="py-3 px-4 text-slate-500 font-mono text-[11px]">
                        {payment.isPaid ? (
                          <div>
                            <div>{payment.paidDate || 'تم الدفع'}</div>
                            <div className="text-slate-400 text-[10px]">{payment.receiptNumber}</div>
                          </div>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={() => onOpenReceiptModalForApt(apt.id)}
                            className="p-1.5 text-slate-600 dark:text-slate-300 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-slate-800 rounded-lg transition-colors"
                            title="طباعة إيصال سداد رسمي"
                          >
                            <Receipt className="w-4 h-4" />
                          </button>

                          <button
                            onClick={() => onOpenStatementModalForApt(apt.id)}
                            className="p-1.5 text-slate-600 dark:text-slate-300 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-slate-800 rounded-lg transition-colors"
                            title="كشف حساب الشقة الشامل"
                          >
                            <FileText className="w-4 h-4" />
                          </button>

                          <button
                            onClick={() => onRecordCustomPayment(apt.id)}
                            className="p-1.5 text-slate-600 dark:text-slate-300 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-slate-800 rounded-lg transition-colors"
                            title="سداد مخصص أو جزئي مع ملاحظات"
                          >
                            <DollarSign className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Edit Subscription Override for specific month */}
      {editingOverrideApt && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white mb-2">
              تعديل قيمة الاشتراك لشهر {getArabicMonthName(selectedMonth)} {selectedYear}
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              شقة {editingOverrideApt.unitNumber} - الساكن: {editingOverrideApt.residentName}
            </p>

            <form onSubmit={handleSaveOverride} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  المبلغ الجديد (جنيه):
                </label>
                <input
                  type="number"
                  step="0.25"
                  value={overrideValue}
                  onChange={(e) => setOverrideValue(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden text-slate-900 dark:text-white font-mono"
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingOverrideApt(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-xl shadow-xs"
                >
                  حفظ التعديل
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
