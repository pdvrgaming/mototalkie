import React, { useEffect, useRef, useState } from "react";

export interface ThemedOption {
  value: string;
  label: string;
}

interface ThemedSelectProps {
  id?: string;
  ariaLabel: string;
  value: string;
  options: ThemedOption[];
  onChange: (value: string) => void;
  compact?: boolean;
}

export const ThemedSelect: React.FC<ThemedSelectProps> = ({
  id,
  ariaLabel,
  value,
  options,
  onChange,
  compact = false
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDocDown = (ev: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(ev.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDocDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDocDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const current = options.find((o) => o.value === value) || options[0] || { value: "", label: "SELECT" };

  return (
    <div ref={rootRef} className={`themed-select-wrap${compact ? " compact" : ""}`}>
      <button
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        className={`themed-select-trigger mono${open ? " open" : ""}`}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="themed-select-value">{current.label}</span>
        <svg
          className="themed-select-caret"
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.6"
          aria-hidden="true"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {open && (
        <div role="listbox" aria-label={ariaLabel} className="themed-select-menu">
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={active}
                className={`themed-select-item mono${active ? " active" : ""}`}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
              >
                <span>{opt.label}</span>
                {active && <span className="themed-select-dot" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
