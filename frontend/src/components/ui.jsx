// Small shared UI pieces for the V4 screens.
import { useLayoutEffect, useRef } from "react";

export function Modal({ label, labelledBy, role = "dialog", onClose, children }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement;
    if (dialog.showModal) {
      dialog.showModal();
    } else {
      dialog.setAttribute("open", "");
      dialog.querySelector("button, textarea")?.focus();
    }
    // A phone keyboard can shrink the visual viewport without resizing the layout.
    const viewport = window.visualViewport;
    function fitDialog() {
      if (!viewport || viewport.scale !== 1) return;
      dialog.style.setProperty("--visible-height", `${viewport.height}px`);
      dialog.style.setProperty("--visible-top", `${viewport.offsetTop}px`);
    }
    fitDialog();
    viewport?.addEventListener("resize", fitDialog);
    viewport?.addEventListener("scroll", fitDialog);
    return () => {
      viewport?.removeEventListener("resize", fitDialog);
      viewport?.removeEventListener("scroll", fitDialog);
      dialog.close?.();
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  function keepFocus(event) {
    if (event.key === "Escape" && !ref.current.showModal) {
      event.preventDefault();
      onClose?.();
    }
    if (event.key !== "Tab") return;
    const controls = [...ref.current.querySelectorAll(
      "button:enabled, input:enabled, select:enabled, textarea:enabled, a[href], summary, [tabindex='0']",
    )].filter((element) => element.getClientRects().length);
    const first = controls[0];
    const last = controls.at(-1);
    if (first && event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (last && !event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <dialog ref={ref} className="overlay" aria-label={label} aria-labelledby={labelledBy} aria-modal="true" role={role}
      onKeyDown={keepFocus}
      onCancel={(event) => { event.preventDefault(); onClose?.(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose?.(); }}>
      {children}
    </dialog>
  );
}

const PATHS = {
  arrow: <><path d="M4 12h16m-7-7 7 7-7 7"/></>,
  chat: <><path d="M20 10.5c0 4.3-3.8 7.5-8.6 7.5a12 12 0 01-3.3-.5L3 20l1.2-5A7.3 7.3 0 013 10.5C3 6.2 6.8 3 11.5 3S20 6.2 20 10.5Z"/><path d="M8 9h7m-7 3h4"/></>,
  card: <><rect x="4" y="5" width="16" height="16" rx="3"/><path d="M8 2h8m-8 8h8m-8 4h5"/></>,
  discuss: <><path d="M12 15H8l-5 3 1-5a6 6 0 01-1.5-4C2.5 5.5 6 3 10 3s7.5 2.5 7.5 6v1"/><path d="M21 16a5 4.5 0 10-5 4.5l2-.4 3.5 1.4-.9-3.5z"/></>,
  bars: <><path d="M3 9v6m4-10v14m5-17v20m5-16v12m4-9v6"/></>,
  book: <><path d="M12 6c-3-2-6-2-10-2v15c4 0 7 0 10 2 3-2 6-2 10-2V4c-4 0-7 0-10 2v15"/></>,
  note: <><path d="M10 17V5l11-2v12M10 9l11-2"/><ellipse cx="6.5" cy="17.5" rx="3.5" ry="2.8"/><ellipse cx="17.5" cy="15.5" rx="3.5" ry="2.8"/></>,
  sun: <><path d="M2 17h20m-17 4h14M6 17a6 6 0 0112 0M12 3v4M3 7l3 3m15-3-3 3"/></>,
  light: <><path d="M9 17c0-3-4-3.3-4-8a7 7 0 0114 0c0 4.7-4 5-4 8zM10 21h4M12 17v-6l-2-2m2 2 2-2"/></>,
  target: <><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></>,
  history: <><path d="M4 10a8.5 8.5 0 118 10.5A9 9 0 014 16m0-6V4m0 6h6m2-3v5l4 2"/></>,
  spark: <><path d="M10 4c1 6 2 8 8 9-6 1-7 3-8 9-1-6-2-8-8-9 6-1 7-3 8-9ZM19 2v6m-3-3h6"/></>,
  pause: <path d="M8 5v14m8-14v14" strokeWidth="4" />,
  mic: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></>,
  replay: <><path d="M4 12a8 8 0 1 0 2.4-5.7" /><path d="M4 4v4h4" /></>,
  keyboard: <><rect x="3" y="6" width="18" height="12" rx="2" /><path d="M7 10h.01M11 10h.01M15 10h.01M7 14h10" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>,
  speaker: <><path d="M11 5 6 9H3v6h3l5 4z" /><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" /></>,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  check: <path d="m5 12 5 5 9-10" />,
  chevron: <path d="m9 6 6 6-6 6" />,
  back: <path d="m15 6-6 6 6 6" />,
  phone: <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />,
  offline: <><path d="M2 8.8a15 15 0 0 1 4.2-2.6M10.7 5.1A15 15 0 0 1 22 8.8M5 12.5a10 10 0 0 1 5.2-2.4M16.9 10.8a10 10 0 0 1 2.1 1.7M8.5 16a5 5 0 0 1 7 0M12 20h.01" /><path d="m2 2 20 20" /></>,
  play: <path d="M7 5v14l11-7z" />,
  download: <><path d="M12 4v11M7 10l5 5 5-5" /><path d="M5 20h14" /></>,
  star: <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" />,
};

export function Icon({ name, size = 18, strokeWidth = 2, className = "" }) {
  return (
    <svg
      className={`icon ${className}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={name === "play" || name === "star" ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {PATHS[name]}
    </svg>
  );
}

export function Monogram({ size = "md", speaking = false }) {
  return (
    <div className={`monogram monogram-${size}${speaking ? " is-speaking" : ""}`} aria-hidden="true">
      C
    </div>
  );
}

export function ProgressDots({ total, current, tone = "ink", onSelectTurn, disabled = false, clickable = {} }) {
  if (!total) return null;
  const hasReview = Object.keys(clickable).length > 0;
  return (
    <div className={`dots dots-${tone}`} role={hasReview ? "group" : "img"} aria-label={`Question ${current} of ${total}`}>
      {Array.from({ length: total }, (_, index) => {
        const position = index + 1;
        const cls = position < current ? "on" : position === current ? "now" : "";
        return position < current && clickable[position] ? (
          <button key={position} className={cls} type="button" aria-label={`Review question ${position}`} disabled={disabled} onClick={() => onSelectTurn?.(position)} />
        ) : <i key={position} className={cls} aria-hidden="true" />;
      })}
    </div>
  );
}

// Decorative only: shows that the mic is live. It does not measure volume.
export function Waveform({ active }) {
  const bars = [6, 12, 18, 10, 22, 14, 8, 16, 24, 12, 18, 9, 14, 20, 7];
  return (
    <div className={`wave${active ? " is-active" : ""}`} aria-hidden="true">
      {bars.map((height, index) => (
        <i key={index} style={{ height: `${height}px`, animationDelay: `${(index % 5) * 0.12}s` }} />
      ))}
    </div>
  );
}

export function Chip({ tone = "neutral", children }) {
  return <span className={`chip chip-${tone}`}>{children}</span>;
}

export function Toggle({ checked, onChange, label, hint, testId, disabled = false }) {
  return (
    <label className="toggle-row">
      <span>
        <b>{label}</b>
        {hint ? <small>{hint}</small> : null}
      </span>
      <input type="checkbox" disabled={disabled} checked={checked} onChange={(event) => onChange(event.target.checked)} data-testid={testId} />
      <i className="toggle-track" aria-hidden="true" />
    </label>
  );
}
