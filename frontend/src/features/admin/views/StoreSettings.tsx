import { useEffect, useState } from "react";
import { ImagePlus, Loader2, X } from "lucide-react";
import { api } from "@/services/api";
import { compress } from "../products/ImageUploader";
import { BrandMark, setBrand, useBrand } from "../ui/brand";
import { toast } from "../ui/store";

/** Store name and logo: shown in the dashboard, login and reports. */
export function StoreSettings() {
  const brand = useBrand();
  const [name, setName] = useState(brand.storeName);
  const [busy, setBusy] = useState(false);
  useEffect(() => setName(brand.storeName), [brand.storeName]);
  const save = async (patch: { storeName?: string; storeLogo?: string }) => {
    setBusy(true);
    try {
      const data = await api<{ storeName: string; storeLogo: string }>(
        "/api/orders",
        { resource: "settings", ...patch },
        "PATCH"
      );
      setBrand({ storeName: data.storeName, storeLogo: data.storeLogo });
      toast("تم حفظ بيانات المتجر");
    } catch (error) {
      toast(error instanceof Error ? error.message : "تعذر الحفظ", {
        tone: "error",
      });
    } finally {
      setBusy(false);
    }
  };
  const upload = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try {
      const { src } = await api<{ src: string }>(
        "/api/media",
        await compress(file)
      );
      await save({ storeLogo: src });
    } catch (error) {
      toast(error instanceof Error ? error.message : "تعذر رفع الشعار", {
        tone: "error",
      });
      setBusy(false);
    }
  };
  return (
    <div className="ops store-card">
      <BrandMark className="store-logo" />
      <div className="store-fields">
        <h3>المتجر</h3>
        <p>الاسم والشعار يظهران في لوحة التحكم وصفحة الدخول والتقارير.</p>
        <form
          className="store-row"
          onSubmit={event => {
            event.preventDefault();
            void save({ storeName: name });
          }}
        >
          <input
            className="ops-input"
            value={name}
            maxLength={40}
            placeholder="اسم متجرك"
            aria-label="اسم المتجر"
            onChange={event => setName(event.target.value)}
          />
          <button
            type="submit"
            className="ops-btn primary"
            disabled={busy || name.trim() === brand.storeName}
          >
            حفظ الاسم
          </button>
        </form>
        <div className="store-row">
          <label className="ops-btn tinted" style={{ cursor: "pointer" }}>
            {busy ? (
              <Loader2 size={16} className="ops-spin" />
            ) : (
              <ImagePlus size={16} />
            )}
            {brand.storeLogo ? "تغيير الشعار" : "رفع شعار"}
            <input
              type="file"
              accept="image/*"
              hidden
              onChange={event => {
                void upload(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </label>
          {brand.storeLogo && (
            <button
              type="button"
              className="ops-btn plain"
              disabled={busy}
              onClick={() => void save({ storeLogo: "" })}
            >
              <X size={16} />
              إزالة الشعار
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
