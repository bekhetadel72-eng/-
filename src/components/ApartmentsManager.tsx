import React, { useState } from 'react';
import {
  Users,
  Plus,
  Edit,
  Trash2,
  Phone,
  FileText,
  Receipt,
  Droplet,
  Banknote,
  Search,
  CheckCircle2,
  Building2,
} from 'lucide-react';
import { useBuilding } from '../context/BuildingContext';
import { Apartment } from '../types/building';
import { formatCurrency } from '../utils/arabicNumbers';

interface ApartmentsManagerProps {
  onOpenReceiptModalForApt: (aptId: string) => void;
  onOpenStatementModalForApt: (aptId: string) => void;
}

export const ApartmentsManager: React.FC<ApartmentsManagerProps> = ({
  onOpenReceiptModalForApt,
  onOpenStatementModalForApt,
}) => {
  const {
    apartments,
    addApartment,
    updateApartment,
    deleteApartment,
    getApartmentMonthlyDepositYield,
  } = useBuilding();

  const [searchQuery, setSearchQuery] = useState('');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingApt, setEditingApt] = useState<Apartment | null>(null);
  const [apartmentToDelete, setApartmentToDelete] = useState<Apartment | null>(null);

  // Form state
  const [formData, setFormData] = useState<{
    unitNumber: string;
    floor: number;
    floorName: string;
    residentName: string;
    phone: string;
    isFixedSubscription: boolean;
    fixedSubscriptionAmount: number;
    waterShare: number;
    notes: string;
  }>({
    unitNumber: '',
    floor: 1,
    floorName: 'الأول',
    residentName: '',
    phone: '',
    isFixedSubscription: false,
    fixedSubscriptionAmount: 200,
    waterShare: 1,
    notes: '',
  });

  const floorNamesMap: { [key: number]: string } = {
    1: 'الأول',
    2: 'الثاني',
    3: 'الثالث',
    4: 'الرابع',
    5: 'الخامس',
    6: 'السادس',
    7: 'السابع',
    8: 'الثامن',
  };

  const handleOpenAdd = () => {
    setEditingApt(null);
    setFormData({
      unitNumber: '',
      floor: 1,
      floorName: 'الأول',
      residentName: '',
      phone: '',
      isFixedSubscription: false,
      fixedSubscriptionAmount: 200,
      waterShare: 1,
      notes: '',
    });
    setIsAddModalOpen(true);
  };

  const handleOpenEdit = (apt: Apartment) => {
    setEditingApt(apt);
    setFormData({
      unitNumber: apt.unitNumber,
      floor: apt.floor,
      floorName: apt.floorName,
      residentName: apt.residentName,
      phone: apt.phone || '',
      isFixedSubscription: apt.isFixedSubscription,
      fixedSubscriptionAmount: apt.fixedSubscriptionAmount || 200,
      waterShare: apt.waterShare,
      notes: apt.notes || '',
    });
    setIsAddModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const floorName = floorNamesMap[formData.floor] || `الدور ${formData.floor}`;

    if (editingApt) {
      updateApartment({
        ...editingApt,
        unitNumber: formData.unitNumber,
        floor: formData.floor,
        floorName,
        residentName: formData.residentName,
        phone: formData.phone,
        isFixedSubscription: formData.isFixedSubscription,
        fixedSubscriptionAmount: formData.fixedSubscriptionAmount,
        waterShare: formData.waterShare,
        notes: formData.notes,
      });
    } else {
      addApartment({
        id: formData.unitNumber,
        unitNumber: formData.unitNumber,
        floor: formData.floor,
        floorName,
        residentName: formData.residentName,
        phone: formData.phone,
        isFixedSubscription: formData.isFixedSubscription,
        fixedSubscriptionAmount: formData.fixedSubscriptionAmount,
        waterShare: formData.waterShare,
        notes: formData.notes,
      });
    }
    setIsAddModalOpen(false);
  };

  const filteredApartments = apartments.filter(
    (a) =>
      a.residentName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.unitNumber.includes(searchQuery) ||
      (a.phone && a.phone.includes(searchQuery))
  );

  // Group by floor
  const floors = Array.from(new Set(filteredApartments.map((a) => a.floor))).sort((a, b) => a - b);

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Users className="w-5 h-5 text-amber-500" />
              <span>دليل سكان ووحدات عمارة أولاد الملك ({apartments.length} شقة)</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              إمكانية تعديل أسماء وبيانات السكان، إضافة أو حذف شقق، وتعيين حصص المياه ونوع الاشتراك
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleOpenAdd}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold flex items-center gap-2 shadow-xs transition-colors shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة شقة جديدة</span>
            </button>
          </div>
        </div>
      </div>

      {/* Search Input */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="بحث باسم الساكن أو رقم الشقة أو التليفون..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-3 pr-9 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-hidden text-slate-900 dark:text-white"
          />
        </div>
      </div>

      {/* Apartments grouped by floor */}
      <div className="space-y-6">
        {floors.map((floorNum) => {
          const floorApts = filteredApartments.filter((a) => a.floor === floorNum);
          const floorName = floorApts[0]?.floorName || `الدور ${floorNum}`;

          return (
            <div
              key={floorNum}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs"
            >
              <div className="bg-slate-50 dark:bg-slate-800/80 px-5 py-3 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-amber-500" />
                  <span className="font-bold text-sm text-slate-900 dark:text-white">
                    الدور {floorName}
                  </span>
                </div>
                <span className="text-xs text-slate-500">
                  {floorApts.length} شقق
                </span>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {floorApts.map((apt) => {
                  const yields = getApartmentMonthlyDepositYield(apt.id);

                  return (
                    <div
                      key={apt.id}
                      className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors"
                    >
                      {/* Left: Apt info */}
                      <div className="space-y-1">
                        <div className="flex items-center gap-3">
                          <span className="font-mono font-bold text-sm text-slate-900 dark:text-white bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-lg">
                            شقة {apt.unitNumber}
                          </span>
                          <span className="font-bold text-sm text-slate-900 dark:text-white">
                            {apt.residentName}
                          </span>
                        </div>

                        {apt.phone && (
                          <div className="flex items-center gap-1.5 text-xs text-slate-500 font-mono">
                            <Phone className="w-3 h-3" />
                            <span>{apt.phone}</span>
                          </div>
                        )}

                        <div className="flex items-center gap-2 pt-1 flex-wrap text-[11px]">
                          {/* Fixed or standard subscription tag */}
                          {apt.isFixedSubscription ? (
                            <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800 font-medium">
                              اشتراك شهري ثابت: 200 ج
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                              اشتراك شهري قياسي (150 ج / 293.75 ج)
                            </span>
                          )}

                          {/* Water share */}
                          {apt.waterShare === 1 ? (
                            <span className="px-2 py-0.5 rounded-md bg-cyan-50 text-cyan-800 border border-cyan-200 dark:bg-cyan-950/40 dark:text-cyan-300 dark:border-cyan-800 flex items-center gap-1">
                              <Droplet className="w-3 h-3" />
                              <span>مشترك مياه (حصة كاملة)</span>
                            </span>
                          ) : apt.waterShare === 0.5 ? (
                            <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800 flex items-center gap-1 font-bold">
                              <Droplet className="w-3 h-3" />
                              <span>نصف اشتراك مياه (0.5 حصة)</span>
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                              غير مشترك بالمياه والمواتير
                            </span>
                          )}

                          {/* Monthly Yield */}
                          {yields.totalMonthlyYield > 0 && (
                            <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800 font-mono">
                              عائد ودائع: +{yields.totalMonthlyYield.toFixed(2)} ج/شهر
                            </span>
                          )}
                        </div>

                        {apt.notes && (
                          <p className="text-[11px] text-slate-500 pt-0.5">{apt.notes}</p>
                        )}
                      </div>

                      {/* Right: Actions */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={() => onOpenReceiptModalForApt(apt.id)}
                          className="px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 rounded-lg flex items-center gap-1 transition-colors"
                          title="إصدار إيصال سداد"
                        >
                          <Receipt className="w-3.5 h-3.5 text-amber-600" />
                          <span>إيصال</span>
                        </button>

                        <button
                          onClick={() => onOpenStatementModalForApt(apt.id)}
                          className="px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 dark:text-blue-300 rounded-lg flex items-center gap-1 transition-colors"
                          title="كشف حساب الساكن"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>كشف حساب</span>
                        </button>

                        <button
                          onClick={() => handleOpenEdit(apt)}
                          className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                          title="تعديل بيانات الساكن"
                        >
                          <Edit className="w-4 h-4" />
                        </button>

                        <button
                          onClick={() => setApartmentToDelete(apt)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                          title="حذف الشقة"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal: Add / Edit Apartment */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white mb-4">
              {editingApt ? `تعديل بيانات شقة ${editingApt.unitNumber}` : 'إضافة شقة جديدة للعمارة'}
            </h3>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    رقم الشقة:
                  </label>
                  <input
                    type="text"
                    value={formData.unitNumber}
                    onChange={(e) => setFormData({ ...formData, unitNumber: e.target.value })}
                    placeholder="مثال: 101"
                    className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    الدور:
                  </label>
                  <select
                    value={formData.floor}
                    onChange={(e) => setFormData({ ...formData, floor: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden cursor-pointer"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((f) => (
                      <option key={f} value={f}>
                        {floorNamesMap[f] || `الدور ${f}`}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  اسم الساكن / المالك:
                </label>
                <input
                  type="text"
                  value={formData.residentName}
                  onChange={(e) => setFormData({ ...formData, residentName: e.target.value })}
                  placeholder="مثال: أ/ فلان الفلاني"
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  رقم الهاتف (اختياري):
                </label>
                <input
                  type="text"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  placeholder="01xxxxxxxxx"
                  className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
                />
              </div>

              {/* Subscription Type */}
              <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl space-y-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.isFixedSubscription}
                    onChange={(e) => setFormData({ ...formData, isFixedSubscription: e.target.checked })}
                    className="rounded text-amber-600"
                  />
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    اشتراك شهري ثابت (مثل الـ 4 شقق: 200 ج)
                  </span>
                </label>

                {formData.isFixedSubscription && (
                  <div>
                    <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                      مبلغ الاشتراك الثابت (جنيه):
                    </label>
                    <input
                      type="number"
                      value={formData.fixedSubscriptionAmount}
                      onChange={(e) => setFormData({ ...formData, fixedSubscriptionAmount: Number(e.target.value) })}
                      className="w-32 px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-300 rounded-lg"
                    />
                  </div>
                )}
              </div>

              {/* Water share */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  المشاركة في حساب المياه والمواتير:
                </label>
                <select
                  value={formData.waterShare}
                  onChange={(e) => setFormData({ ...formData, waterShare: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-hidden"
                >
                  <option value={1}>مشترك كامل (1.0 حصة)</option>
                  <option value={0.5}>نصف اشتراك (0.5 حصة - مثل مدحت عجيب)</option>
                  <option value={0}>غير مشترك في المياه (0 حصة)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  ملاحظات:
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
                  className="px-5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl shadow-xs"
                >
                  {editingApt ? 'حفظ البيانات' : 'إضافة الشقة'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* In-App Delete Apartment Confirmation Modal */}
      {apartmentToDelete && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-sm w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="p-2 bg-rose-100 dark:bg-rose-950/60 rounded-xl">
                <Trash2 className="w-5 h-5" />
              </div>
              <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                تأكيد حذف الشقة
              </h4>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              هل أنت متأكد من حذف شقة رقم{' '}
              <span className="font-bold text-slate-900 dark:text-white">"{apartmentToDelete.unitNumber}"</span>{' '}
              الخاصة بالساكن{' '}
              <span className="font-bold text-slate-900 dark:text-white">
                {apartmentToDelete.residentName}
              </span>
              ؟ سيتم حذف جميع السجلات المرتبطة بها.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setApartmentToDelete(null)}
                className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteApartment(apartmentToDelete.id);
                  setApartmentToDelete(null);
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
