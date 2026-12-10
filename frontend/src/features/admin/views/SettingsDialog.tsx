import { AutomationSettings } from "./AutomationSettings";
import { StoreSettings } from "./StoreSettings";
import { InventoryTools } from "../InventoryTools";
import { Loader2, RefreshCw, Settings, X } from "lucide-react";
import type { DashboardContext } from "../useDashboard";
import { MetaCapiSettings } from "./MetaCapiSettings";
export function SettingsDialog({ context }: { context: DashboardContext }) {
  const {
    loadSettings,
    settingsOpen,
    setSettingsOpen,
    error,
    setError,
    pixelIdDraft,
    setPixelIdDraft,
    savePixelId,
    savingPixelId,
    pixelNotice,
    startNewProvider,
    providers,
    selectProviderForEdit,
    editingProviderId,
    providerNameDraft,
    refreshStock,
    selectedProviderId,
    activeProviderId,
    stockProducts,
    setProviderNameDraft,
    provider,
    setProvider,
    token,
    setToken,
    saveProviderProfile,
    savingSettings,
    saveShippingMode,
    shipFromStock,
    selectedStockProductId,
    setSelectedStockProductId,
  } = context;
  return (
    <>
      {settingsOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/25 p-0 backdrop-blur-[3px] sm:items-center sm:p-6"
          onClick={() => setSettingsOpen(false)}
        >
          <section
            className="max-h-[94vh] w-full max-w-5xl overflow-y-auto rounded-t-[26px] bg-[#f2f2f7] p-5 shadow-2xl sm:rounded-[26px] sm:p-7"
            onClick={event => event.stopPropagation()}
          >
            <div className="mb-6 flex items-start justify-between">
              <div>
                <h2 className="mt-1 text-2xl font-bold text-slate-950">
                  إعدادات المتجر
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  اسم المتجر، Meta، شركات التوصيل والمخزون.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-slate-500 shadow-sm shadow-[0_1px_2px_rgba(0,0,0,.04),0_6px_20px_rgba(0,0,0,.04)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {error && (
              <div className="mb-4 flex items-center justify-between rounded-2xl bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700 ring-1 ring-rose-100">
                <span>{error}</span>
                <button type="button" onClick={() => setError("")}>
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}
            <StoreSettings />
            <div className="mb-5 rounded-[18px] bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,.04),0_6px_20px_rgba(0,0,0,.04)]">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-slate-950">
                    معرّف Meta Pixel
                  </h3>
                  <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500">
                    يُستخدم لربط زيارات المتجر وأحداث الطلبات بحساب Meta.
                    التغيير يُطبّق عند إعادة تحميل صفحة المتجر.
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700">
                  Meta
                </span>
              </div>
              <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                <label className="flex-1 text-xs font-bold text-slate-500">
                  Pixel ID
                  <input
                    value={pixelIdDraft}
                    onChange={event => setPixelIdDraft(event.target.value)}
                    inputMode="numeric"
                    maxLength={20}
                    placeholder="مثال: 837444182648161"
                    dir="ltr"
                    aria-label="معرّف Meta Pixel"
                    className="mt-1.5 w-full rounded-xl border-0 bg-[rgba(118,118,128,.12)] min-h-[46px] px-3 text-left text-sm font-bold tracking-wide outline-none focus:bg-white focus:ring-2 focus:ring-[#16804f]/30"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => void savePixelId()}
                  disabled={savingPixelId}
                  className="self-end min-h-[46px] whitespace-nowrap rounded-xl bg-[#16804f] px-5 text-sm font-bold text-white hover:bg-[#11673f] disabled:opacity-60"
                >
                  {savingPixelId ? "جارٍ الحفظ..." : "حفظ معرّف Pixel"}
                </button>
              </div>
              <p className="mt-2 text-xs text-slate-400">
                يجب أن يكون المعرّف أرقاماً فقط. اتركه فارغاً إذا أردت إيقاف
                التتبع.
              </p>
              {pixelNotice && (
                <p
                  className={`mt-3 rounded-xl px-3 py-2 text-sm font-bold ${pixelNotice.type === "success" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}
                  role="status"
                >
                  {pixelNotice.message}
                </p>
              )}
            </div>
            <MetaCapiSettings />
            <AutomationSettings />
            <div className="grid gap-5 lg:grid-cols-[1.1fr_.9fr]">
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="font-bold text-slate-900">الشركات المرتبطة</h3>
                  <button
                    type="button"
                    onClick={startNewProvider}
                    className="rounded-xl bg-[#16804f] px-3 py-2 text-xs font-bold text-white"
                  >
                    + شركة جديدة
                  </button>
                </div>
                {providers.length === 0 ? (
                  <div className="rounded-2xl bg-white p-8 text-center text-sm font-bold text-slate-500 shadow-[0_1px_2px_rgba(0,0,0,.04),0_6px_20px_rgba(0,0,0,.04)]">
                    لا توجد شركة توصيل بعد.
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {providers.map(item => (
                      <button
                        type="button"
                        key={item.id}
                        onClick={() => selectProviderForEdit(item)}
                        className={`min-h-[108px] rounded-2xl p-4 text-right transition ${editingProviderId === item.id ? "bg-[#16804f] text-white shadow-lg" : "bg-white text-slate-800 shadow-sm shadow-[0_1px_2px_rgba(0,0,0,.04),0_6px_20px_rgba(0,0,0,.04)] hover:-translate-y-0.5 hover:ring-emerald-300"}`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-base font-bold">
                            {item.name}
                          </span>
                          <span
                            className={`rounded-full px-2 py-1 text-[10px] font-bold ${editingProviderId === item.id ? "bg-white/15 text-emerald-200" : item.tokenConfigured ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}
                          >
                            {item.tokenConfigured ? "متصل" : "يحتاج توكن"}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="rounded-[18px] bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,.04),0_6px_20px_rgba(0,0,0,.04)]">
                {editingProviderId ? (
                  <>
                    <div className="mb-5 flex items-center justify-between">
                      <div>
                        <p className="text-xs font-bold text-emerald-600">
                          تفاصيل الشركة
                        </p>
                        <h3 className="mt-1 text-lg font-bold">
                          {providerNameDraft || "شركة التوصيل"}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void refreshStock(
                            selectedProviderId || activeProviderId
                          )
                        }
                        className="flex items-center gap-1 rounded-xl bg-slate-100 px-3 py-2 text-xs font-bold text-slate-600"
                      >
                        <RefreshCw className="h-3.5 w-3.5" /> تحديث المخزون
                      </button>
                    </div>
                    <div className="mb-5 grid grid-cols-2 gap-3">
                      <div className="rounded-2xl bg-emerald-50 p-4">
                        <p className="text-xs font-bold text-emerald-700">
                          المنتجات المتاحة
                        </p>
                        <p className="mt-2 text-2xl font-bold text-emerald-900">
                          {stockProducts.length}
                        </p>
                      </div>
                      <div className="rounded-2xl bg-blue-50 p-4">
                        <p className="text-xs font-bold text-blue-700">
                          إجمالي الكمية
                        </p>
                        <p className="mt-2 text-2xl font-bold text-blue-900">
                          {stockProducts.reduce(
                            (sum, item) => sum + item.quantity,
                            0
                          )}
                        </p>
                      </div>
                    </div>
                    <div className="space-y-3">
                      <label className="block text-xs font-bold text-slate-500">
                        اسم الشركة
                        <input
                          value={providerNameDraft}
                          onChange={event =>
                            setProviderNameDraft(event.target.value)
                          }
                          className="mt-1.5 w-full rounded-xl border-0 bg-[rgba(118,118,128,.12)] px-3 py-3 text-sm font-bold outline-none focus:ring-4 focus:ring-[rgba(22,128,79,.25)]"
                        />
                      </label>
                      <label className="block text-xs font-bold text-slate-500">
                        Provider
                        <input
                          value={provider}
                          onChange={event => setProvider(event.target.value)}
                          dir="ltr"
                          className="mt-1.5 w-full rounded-xl border-0 bg-[rgba(118,118,128,.12)] min-h-[46px] px-3 text-left text-sm font-bold outline-none focus:ring-4 focus:ring-[rgba(22,128,79,.25)]"
                        />
                      </label>
                      <label className="block text-xs font-bold text-slate-500">
                        التوكن
                        <input
                          type="password"
                          value={token}
                          onChange={event => setToken(event.target.value)}
                          placeholder="اتركه فارغاً للإبقاء على التوكن الحالي"
                          dir="ltr"
                          className="mt-1.5 w-full rounded-xl border-0 bg-[rgba(118,118,128,.12)] min-h-[46px] px-3 text-left text-sm font-bold outline-none focus:ring-4 focus:ring-[rgba(22,128,79,.25)]"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => void saveProviderProfile()}
                        disabled={savingSettings}
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#16804f] px-4 py-3.5 text-sm font-bold text-white disabled:opacity-60"
                      >
                        {savingSettings && (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        )}{" "}
                        حفظ بيانات الشركة
                      </button>
                    </div>
                    <div className="mt-5 rounded-2xl bg-amber-50 p-4">
                      <p className="text-xs font-bold text-amber-800">
                        طريقة الشحن
                      </p>
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => void saveShippingMode(true)}
                          className={`rounded-xl px-3 py-2.5 text-xs font-bold ${shipFromStock ? "bg-emerald-500 text-white" : "bg-white text-slate-500"}`}
                        >
                          من stock
                        </button>
                        <button
                          type="button"
                          onClick={() => void saveShippingMode(false)}
                          className={`rounded-xl px-3 py-2.5 text-xs font-bold ${!shipFromStock ? "bg-blue-500 text-white" : "bg-white text-slate-500"}`}
                        >
                          بدون stock
                        </button>
                      </div>
                      <select
                        value={selectedStockProductId}
                        onChange={event =>
                          setSelectedStockProductId(event.target.value)
                        }
                        disabled={!shipFromStock || stockProducts.length === 0}
                        className="mt-3 w-full rounded-xl bg-white px-3 py-3 text-xs font-bold disabled:opacity-60"
                      >
                        <option value="">
                          {stockProducts.length
                            ? "منتج اختياري — stock مباشر"
                            : "الشركة لا توفر كتالوج منتجات؛ stock مباشر"}
                        </option>
                        {stockProducts.map(item => (
                          <option key={item.id} value={item.id}>
                            {item.name} · المتاح {item.quantity}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                ) : (
                  <div className="flex min-h-[360px] flex-col items-center justify-center rounded-2xl bg-slate-50 p-8 text-center">
                    <Settings className="h-10 w-10 text-slate-300" />
                    <h3 className="mt-4 font-bold text-slate-700">
                      اختر شركة توصيل
                    </h3>
                    <p className="mt-2 max-w-xs text-sm leading-6 text-slate-500">
                      اضغط على إحدى البطاقات لعرض التوكن، تفاصيل الاتصال،
                      ومعلومات المخزون.
                    </p>
                  </div>
                )}
              </div>
            </div>
            <InventoryTools
              providerId={editingProviderId || activeProviderId}
              onChanged={async () => {
                await loadSettings();
              }}
            />
          </section>
        </div>
      )}
    </>
  );
}
