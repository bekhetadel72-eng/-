import React from 'react';
import { Printer, X, Building2, CheckCircle2, Share2 } from 'lucide-react';
import { useBuilding } from '../context/BuildingContext';
import {
  formatCurrency,
  getArabicMonthName,
  tafqeetArabic,
  formatDateArabic,
} from '../utils/arabicNumbers';

interface PaymentReceiptModalProps {
  aptId: string;
  onClose: () => void;
}

export const PaymentReceiptModal: React.FC<PaymentReceiptModalProps> = ({ aptId, onClose }) => {
  const {
    settings,
    apartments,
    selectedYear,
    selectedMonth,
    calculateMonthlyDue,
    getPaymentForApt,
  } = useBuilding();

  const apt = apartments.find((a) => a.id === aptId);
  if (!apt) return null;

  const payment = getPaymentForApt(apt.id, selectedYear, selectedMonth);
  const due = calculateMonthlyDue(apt, selectedYear, selectedMonth);
  const amountToPrint = payment.paidAmount > 0 ? payment.paidAmount : due;
  const receiptNum = payment.receiptNumber || `REC-${selectedYear}${String(selectedMonth).padStart(2, '0')}-${apt.unitNumber}`;
  const paymentDate = payment.paidDate || new Date().toISOString().split('T')[0];

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto print:static print:inset-auto print:bg-white print:p-0 print:block print:overflow-visible">
      {/* Outer container */}
      <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-3xl max-w-xl w-full p-6 shadow-2xl relative my-6 print:shadow-none print:border-none print:rounded-none print:p-0 print:my-0 print:mx-auto">
        {/* Modal Controls (Hidden in Print) */}
        <div className="no-print flex items-center justify-between pb-4 mb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <span className="font-bold text-sm text-slate-800 dark:text-slate-200">
              معاينة وطباعة إيصال التحصيل
            </span>
            {payment.isPaid ? (
              <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-semibold flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" />
                مسدد
              </span>
            ) : (
              <span className="text-xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-semibold">
                قيد السداد
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>طباعة الإيصال</span>
            </button>

            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Receipt Paper */}
        <div className="print-card print:border-2! print:border-slate-800! bg-white text-slate-900 p-6 sm:p-8 rounded-2xl border-2 border-slate-800 space-y-6">
          {/* Header */}
          <div className="border-b-2 border-slate-800 pb-4">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-xs font-semibold text-slate-600 block">جمهورية مصر العربية</span>
                <span className="text-xs font-semibold text-slate-600 block">محافظة القاهرة - حي الساحل</span>
                <h2 className="text-xl font-black tracking-tight text-slate-900 mt-1">
                  {settings.buildingName}
                </h2>
                <p className="text-xs text-slate-700">{settings.address}</p>
              </div>

              <div className="text-left font-mono">
                <div className="text-xs text-slate-500">سند قبض واشتراك</div>
                <div className="text-sm font-black text-slate-900 mt-0.5">{receiptNum}</div>
                <div className="text-xs text-slate-600 mt-1">
                  التاريخ: {formatDateArabic(paymentDate)}
                </div>
              </div>
            </div>
          </div>

          {/* Receipt Body */}
          <div className="space-y-4 text-sm leading-relaxed">
            <div className="flex items-baseline justify-between border-b border-dashed border-slate-300 pb-2">
              <span className="text-slate-600 font-medium">وصلنا من السيد / الساكن:</span>
              <span className="text-base font-black text-slate-900">{apt.residentName}</span>
            </div>

            <div className="grid grid-cols-2 gap-4 border-b border-dashed border-slate-300 pb-2">
              <div className="flex items-baseline gap-2">
                <span className="text-slate-600 font-medium">شقة رقم:</span>
                <span className="font-mono font-black text-base">{apt.unitNumber}</span>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-slate-600 font-medium">الدور:</span>
                <span className="font-bold">{apt.floorName}</span>
              </div>
            </div>

            <div className="flex items-baseline justify-between border-b border-dashed border-slate-300 pb-2">
              <span className="text-slate-600 font-medium">عن اشتراك شهر:</span>
              <span className="font-bold text-slate-900">
                {getArabicMonthName(selectedMonth)} لسنة {selectedYear}
              </span>
            </div>

            {/* Line Items */}
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
              <div className="flex items-center justify-between font-bold text-xs text-slate-600 pb-2 border-b border-slate-200">
                <span>بيان المستحقات</span>
                <span>المبلغ</span>
              </div>
              <div className="flex items-center justify-between text-xs py-2 border-b border-slate-100">
                <span>
                  اشتراك صيانة العقار والمصعد والخدمات الشهرية
                  {apt.isFixedSubscription && ' (اشتراك ثابت)'}
                </span>
                <span className="font-mono font-bold">{formatCurrency(due)}</span>
              </div>
              <div className="flex items-center justify-between text-sm font-black pt-2 text-slate-900">
                <span>إجمالي المبلغ المسدد:</span>
                <span className="font-mono text-base">{formatCurrency(amountToPrint)}</span>
              </div>
            </div>

            {/* Tafqeet in Arabic Words */}
            <div className="p-3 bg-amber-50/80 rounded-xl border border-amber-200 text-xs">
              <span className="font-semibold text-amber-900 block mb-0.5">المبلغ بالحروف:</span>
              <span className="font-bold text-slate-900 text-sm">
                {tafqeetArabic(amountToPrint)}
              </span>
            </div>

            {payment.notes && (
              <div className="text-xs text-slate-600 italic">
                ملاحظات: {payment.notes}
              </div>
            )}
          </div>

          {/* Footer & Signatures */}
          <div className="pt-8 border-t-2 border-slate-800 flex items-center justify-between text-xs">
            <div className="text-center w-40">
              <span className="block text-slate-500 mb-8">توقيع الساكن / المستأجر</span>
              <div className="border-t border-dotted border-slate-400 pt-1 text-slate-700">.......................</div>
            </div>

            <div className="text-center w-48">
              <span className="block font-bold text-slate-800 mb-8">
                أمين الصندوق / اتحاد الشاغلين
              </span>
              <div className="border-t border-dotted border-slate-400 pt-1 font-semibold text-slate-900">
                {settings.treasurerName}
              </div>
            </div>
          </div>
        </div>

        {/* Action button in screen */}
        <div className="no-print mt-5 flex items-center justify-end gap-2">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
          >
            إغلاق
          </button>
          <button
            onClick={handlePrint}
            className="px-6 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-xs"
          >
            <Printer className="w-4 h-4" />
            <span>طباعة الإيصال الآن</span>
          </button>
        </div>
      </div>
    </div>
  );
};
