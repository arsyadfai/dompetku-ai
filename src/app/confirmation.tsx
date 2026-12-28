"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { DashboardPundi } from "./dashboard-pundi";

type Confirmation = { title: string; description: string; detail?: string; confirmLabel: string; danger?: boolean };
const ConfirmationContext = createContext<((options: Confirmation) => Promise<boolean>) | null>(null);

export function useConfirmation() {
  const action = useContext(ConfirmationContext);
  if (!action) throw new Error("ConfirmationProvider is required");
  return action;
}

export function ConfirmationProvider({ children }: { children: ReactNode }) {
  const [options, setOptions] = useState<Confirmation | null>(null);
  const resolveRef = useRef<((value: boolean) => void) | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const ask = useCallback((next: Confirmation) => {
    if (resolveRef.current) return Promise.resolve(false);
    return new Promise<boolean>(resolve => { resolveRef.current = resolve; setOptions(next); });
  }, []);
  const settle = useCallback((answer: boolean) => {
    const resolve = resolveRef.current;
    resolveRef.current = null;
    if (dialog.current?.open) dialog.current.close();
    setOptions(null);
    resolve?.(answer);
  }, []);
  useEffect(() => {
    if (!options || !dialog.current) return;
    const element = dialog.current;
    if (!element.open) element.showModal();
    cancel.current?.focus();
    return () => { if (element.open) element.close(); };
  }, [options]);
  useEffect(() => () => { resolveRef.current?.(false); resolveRef.current = null; }, []);
  return <ConfirmationContext.Provider value={ask}>
    {children}
    {options && <dialog ref={dialog} className="confirm-dialog" aria-labelledby="confirm-title" aria-describedby="confirm-description" onCancel={e => { e.preventDefault(); settle(false); }}>
      <div className="confirm-hero"><div className="settings-kicker">KONFIRMASI TINDAKAN</div><DashboardPundi mood={options.danger?"danger":"question"} className="confirm-pundi"/></div>
      <h2 id="confirm-title">{options.title}</h2>
      <p id="confirm-description">{options.description}</p>
      {options.detail && <div className="confirm-detail">{options.detail}</div>}
      <div className="confirm-actions">
        <button ref={cancel} type="button" className="cancel-btn" onClick={()=>settle(false)}>Batal</button>
        <button type="button" className={options.danger?"confirm-danger":"primary-btn"} onClick={()=>settle(true)}>{options.confirmLabel}</button>
      </div>
    </dialog>}
  </ConfirmationContext.Provider>;
}
