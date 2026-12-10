import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";

/**
 * iOS-style pull-down menu: one button that opens a short list of related
 * actions. Closes on outside tap, Escape, or after an item is chosen.
 */
export function Menu({
  label,
  icon,
  className = "ops-btn",
  align = "start",
  up = false,
  caret = true,
  title,
  children,
}: {
  label?: ReactNode;
  icon?: ReactNode;
  className?: string;
  align?: "start" | "end";
  up?: boolean;
  caret?: boolean;
  title?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape, true);
    };
  }, [open]);
  return (
    <div
      className="ops-menu"
      ref={root}
      onClick={event => event.stopPropagation()}
    >
      <button
        type="button"
        className={className}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={typeof label === "string" ? undefined : title}
        title={title}
        onClick={() => setOpen(value => !value)}
      >
        {icon}
        {label}
        {caret && label && <ChevronDown size={15} className="ops-menu-caret" />}
      </button>
      {open && (
        <div
          role="menu"
          className={"ops-menu-list align-" + align + (up ? " up" : "")}
          onClick={event => {
            // Close after a choice, but not when tapping a heading or input.
            if ((event.target as HTMLElement).closest("[role=menuitem]"))
              setOpen(false);
          }}
        >
          {children}
        </div>
      )}
    </div>
  );
}

/** One row of a Menu: a button, or a link when href is given. */
export function MenuItem({
  icon,
  children,
  onClick,
  href,
  external,
  danger,
  checked,
  disabled,
  title,
}: {
  icon?: ReactNode;
  children: ReactNode;
  onClick?: () => void;
  href?: string;
  external?: boolean;
  danger?: boolean;
  checked?: boolean;
  disabled?: boolean;
  title?: string;
}) {
  const className =
    "ops-menu-item" + (danger ? " danger" : "") + (checked ? " checked" : "");
  const body = (
    <>
      <span className="ops-menu-icon" aria-hidden="true">
        {icon}
      </span>
      <span className="ops-menu-text">{children}</span>
      {checked && <span className="ops-menu-check">✓</span>}
    </>
  );
  return href ? (
    <a
      role="menuitem"
      className={className}
      href={href}
      title={title}
      {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
    >
      {body}
    </a>
  ) : (
    <button
      type="button"
      role="menuitem"
      className={className}
      onClick={onClick}
      disabled={disabled}
      title={title}
    >
      {body}
    </button>
  );
}

export function MenuLabel({ children }: { children: ReactNode }) {
  return <p className="ops-menu-label">{children}</p>;
}

export const MenuSeparator = () => <hr className="ops-menu-sep" />;
