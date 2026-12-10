import { useSyncExternalStore } from "react";

/** Store name and logo set in Settings; one source for every screen. */
export type Brand = { storeName: string; storeLogo: string };

const FALLBACK = "متجري";
let brand: Brand = { storeName: "", storeLogo: "" };
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

export function setBrand(next: Partial<Brand>) {
  brand = { ...brand, ...next };
  listeners.forEach(listener => listener());
}

function load() {
  loading ??= fetch("/api/orders?resource=pixel-config")
    .then(response => response.json())
    .then(data =>
      setBrand({
        storeName: String(data.storeName || ""),
        storeLogo: String(data.storeLogo || ""),
      })
    )
    .catch(() => {});
}

export function useBrand() {
  const value = useSyncExternalStore(
    listener => {
      listeners.add(listener);
      load();
      return () => listeners.delete(listener);
    },
    () => brand,
    () => brand
  );
  return { ...value, name: value.storeName || FALLBACK };
}

/** The logo, or the first letter of the name in a rounded square. */
export function BrandMark({
  className = "ios-brand-mark",
}: {
  className?: string;
}) {
  const { name, storeLogo } = useBrand();
  return storeLogo ? (
    <img className={className + " has-logo"} src={storeLogo} alt="" />
  ) : (
    <span className={className} aria-hidden="true">
      {name.slice(0, 1)}
    </span>
  );
}
