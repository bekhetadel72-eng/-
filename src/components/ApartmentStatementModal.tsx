import React from 'react';
import { X, Printer, FileText, CheckCircle2, XCircle, Droplet, Banknote } from 'lucide-react';
import { useBuilding } from '../context/BuildingContext';
import {
  formatCurrency,
  getArabicMonthName,
} from '../utils/arabicNumbers';

interface ApartmentStatementModalProps {
  aptId: string;
  onClose: () => void;
}

export const ApartmentStatementModal: React.FC<ApartmentStatementModalProps> = ({
  aptId,
  onClose,
}) => {
  const {
    settings,
    apartments,
    selectedYear,
    calculateMonthlyDue,
    getPaymentForApt,
    getApartmentMonthlyDepositYield,
  } = useBuilding();

  const apt = apartments.find((a) => a.id === aptId);
  if (!apt) return null;

  const months = Array.from({ length: 12 }, (_, i) => i + 1);
  const depositYield = getApartmentMonthlyDepositYield(apt.id);

  let totalYearDue = 0;
  let totalYearPaid = 0;

  const monthlyRecords = months.map((m) => {
    const due = calculateMonthlyDue(apt, selectedYear, m);
    const pay = getPaymentForApt(apt.id, selectedYear, m);
    totalYearDue += due;
    if (pay.isPaid) {
      totalYearPaid += pay.paidAmount || due;
    } else if (pay.paidAmount > 0) {
      totalYearPaid += pay.paidAmount;
    }
    return {
      month: m,
      monthName: getArabicMonthName(m),
      due,
      paid: pay.paidAmount || (pay.isPaid ? due : 0),
      isPaid: pay.isPaid,
      paidDate: pay.paidDate,
      receiptNumber: pay.receiptNumber,
    };
  });

  const netBalance = totalYearPaid - totalYearDue;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto print:static print:inset-auto print:bg-white print:p-0 print:block print:overflow-visible">
      <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-3xl max-w-2xl w-full p-6 shadow-2xl relative my-6 print:shadow-none print:border-none print:rounded-none print:p-0 print:my-0 print:mx-auto">
        {/* Controls */}
        <div className="no-print flex items-center justify-between pb-4 mb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-blue-600" />
            <h3 className="font-bold text-base text-slate-900 dark:text-white">
              كشف حساب تفصيلي - شقة {apt.unitNumber} ({apt.residentName})
            </h3>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>طباعة كشف الحساب</span>
            </button>
            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Statement Sheet */}
        <div className="print-card bg-white text-slate-900 p-6 rounded-2xl border border-slate-200 space-y-5">
          {/* Statement Header */}
          <div className="border-b-2 border-slate-800 pb-3 flex items-start justify-between">
            <div>
              <h2 className="text-lg font-black text-slate-900">{settings.buildingName}</h2>
              <p className="text-xs text-slate-600">{settings.address}</p>
              <div className="mt-2 text-xs font-semibold text-slate-700">
                كشف حساب سنوي لعام: <span className="font-mono font-bold">{selectedYear}</span>
              </div>
            </div>

            <div className="text-left text-xs space-y-1">
              <div>
                <span className="text-slate-500">الساكن:</span>{' '}
                <span className="font-bold text-slate-900">{apt.residentName}</span>
              </div>
              <div>
                <span className="text-slate-500">رقم الشقة:</span>{' '}
                <span className="font-mono font-bold">شقة {apt.unitNumber}</span>
              </div>
              <div>
                <span className="text-slate-500">الدور:</span>{' '}
                <span className="font-semibold">{apt.floorName}</span>
              </div>
            </div>
          </div>

          {/* Quick Info Badges */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-slate-500 block">نظام الاشتراك:</span>
              <span className="font-bold text-slate-900">
                {apt.isFixedSubscription ? 'اشتراك ثابت 200 ج شهرياً' : 'اشتراك قياسي (150 ج / 293.75 ج)'}
              </span>
            </div>

            <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-slate-500 block">المياه والمواتير:</span>
              <span className="font-bold text-cyan-800">
                {apt.waterShare === 1
                  ? 'مشترك كامل (1.0 حصة)'
                  : apt.waterShare === 0.5
                  ? 'نصف اشتراك (0.5 حصة)'
                  : 'غير مشترك'}
              </span>
            </div>

            <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-slate-500 block">عوائد الودائع البنكية:</span>
              <span className="font-bold text-emerald-700 font-mono">
                {depositYield.totalMonthlyYield > 0
                  ? `+${depositYield.totalMonthlyYield.toFixed(2)} ج/شهر`
                  : 'لا توجد ودائع مشتركة'}
              </span>
            </div>
          </div>

          {/* Monthly Breakdown Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-100 text-slate-600 font-bold border-b border-slate-300">
                <tr>
                  <th className="py-2 px-3">الشهر</th>
                  <th className="py-2 px-3">المستحق</th>
                  <th className="py-2 px-3">المسدد</th>
                  <th className="py-2 px-3">الحالة</th>
                  <th className="py-2 px-3">تاريخ ورقم الإيصال</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {monthlyRecords.map((rec) => (
                  <tr key={rec.month} className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-semibold text-slate-900">
                      {rec.monthName} ({rec.month})
                    </td>
                    <td className="py-2 px-3 font-mono tabular-nums">{formatCurrency(rec.due)}</td>
                    <td className="py-2 px-3 font-mono tabular-nums font-bold text-emerald-700">
                      {formatCurrency(rec.paid)}
                    </td>
                    <td className="py-2 px-3">
                      {rec.isPaid ? (
                        <span className="text-emerald-700 font-bold">مسدد</span>
                      ) : (
                        <span className="text-rose-600 font-bold">غير مسدد</span>
                      )}
                    </td>
                    <td className="py-2 px-3 font-mono text-slate-500 text-[11px]">
                      {rec.isPaid ? `${rec.paidDate || ''} (${rec.receiptNumber || ''})` : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Summary Row */}
          <div className="pt-3 border-t-2 border-slate-800 grid grid-cols-3 gap-4 text-xs font-bold">
            <div>
              <span className="text-slate-500 block">إجمالي المستحق السنوي:</span>
              <span className="text-sm font-mono text-slate-900">{formatCurrency(totalYearDue)}</span>
            </div>
            <div>
              <span className="text-slate-500 block">إجمالي المسدد:</span>
              <span className="text-sm font-mono text-emerald-700">{formatCurrency(totalYearPaid)}</span>
            </div>
            <div>
              <span className="text-slate-500 block">الرصيد المتبقي:</span>
              <span
                className={`text-sm font-mono ${
                  netBalance >= 0 ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {formatCurrency(Math.abs(netBalance))} {netBalance >= 0 ? '(خالص)' : '(مستحق)'}
              </span>
            </div>
          </div>
        </div>

        {/* Modal footer */}
        <div className="no-print mt-5 flex items-center justify-end gap-2">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
          >
            إغلاق
          </button>
          <button
            onClick={() => window.print()}
            className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-xs"
          >
            <Printer className="w-4 h-4" />
            <span>طباعة كشف الحساب</span>
          </button>
        </div>
      </div>
    </div>
  );
};
