import React, { useState } from 'react';
import { X, DollarSign, Receipt, Check } from 'lucide-react';
import { useBuilding } from '../context/BuildingContext';
import { formatCurrency, getArabicMonthName } from '../utils/arabicNumbers';

interface CustomPaymentModalProps {
  aptId: string;
  onClose: () => void;
  onPaymentSuccess: () => void;
}

export const CustomPaymentModal: React.FC<CustomPaymentModalProps> = ({
  aptId,
  onClose,
  onPaymentSuccess,
}) => {
  const {
    settings,
    apartments,
    selectedYear,
    selectedMonth,
    calculateMonthlyDue,
    getPaymentForApt,
    recordPayment,
  } = useBuilding();

  const apt = apartments.find((a) => a.id === aptId);
  if (!apt) return null;

  const currentPay = getPaymentForApt(apt.id, selectedYear, selectedMonth);
  const due = calculateMonthlyDue(apt, selectedYear, selectedMonth);

  const [amount, setAmount] = useState<number>(currentPay.paidAmount > 0 ? currentPay.paidAmount : due);
  const [notes, setNotes] = useState<string>(currentPay.notes || '');
  const [collector, setCollector] = useState<string>(currentPay.collectedBy || settings.treasurerName);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    recordPayment({
      aptId: apt.id,
      year: selectedYear,
      month: selectedMonth,
      amount,
      notes,
      collectedBy: collector,
    });
    onPaymentSuccess();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <DollarSign className="w-5 h-5 text-emerald-600" />
            <h3 className="font-bold text-base text-slate-900 dark:text-white">
              تسجيل سداد اشتراك
            </h3>
          </div>
          <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="my-3 p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl text-xs space-y-1">
          <div className="flex justify-between">
            <span className="text-slate-500">الساكن:</span>
            <span className="font-bold text-slate-900 dark:text-white">{apt.residentName}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">الوحدة:</span>
            <span className="font-mono font-bold">شقة {apt.unitNumber} ({apt.floorName})</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">عن شهر:</span>
            <span className="font-semibold">{getArabicMonthName(selectedMonth)} {selectedYear}</span>
          </div>
          <div className="flex justify-between pt-1 border-t border-slate-200 dark:border-slate-700">
            <span className="text-slate-500">المبلغ المقرر للشهر:</span>
            <span className="font-mono font-bold text-slate-900 dark:text-white">{formatCurrency(due)}</span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              المبلغ المدفوع فعلياً (جنيه):
            </label>
            <input
              type="number"
              step="0.5"
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm font-bold font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              المحصل / أمين الصندوق:
            </label>
            <input
              type="text"
              value={collector}
              onChange={(e) => setCollector(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              ملاحظات السداد (اختياري):
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              placeholder="مثال: نقداً / تحويل بنكي / تم السداد مع دفعة صيانة"
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs"
            >
              تأكيد السداد وتوليد الإيصال
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
