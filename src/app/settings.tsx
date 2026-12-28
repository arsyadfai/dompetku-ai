"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { requestPasswordRecovery, signOut } from "./auth/actions";
import { useRouter } from "next/navigation";
import { updateDisplayName } from "./settings-actions";
import { useConfirmation } from "./confirmation";
import { DashboardPundi } from "./dashboard-pundi";

export type SettingsAccount = { name: string; email: string; verified: boolean; google: boolean; emailProvider: boolean };
type Theme = "system" | "light" | "dark";
const key = "pundira.dashboard.theme";
const event = "pundira-theme-change";
function getTheme(): Theme {
  try {
    const value = window.localStorage.getItem(key);
    return value === "light" || value === "dark" ? value : "system";
  } catch { return "system"; }
}
const serverTheme = (): Theme => "system";
function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(event, callback);
  return () => { window.removeEventListener("storage", callback); window.removeEventListener(event, callback); };
}
function saveTheme(value: Theme) {
  try { window.localStorage.setItem(key, value); window.dispatchEvent(new Event(event)); } catch { /* unavailable storage */ }
}
export function useDashboardTheme() {
  const theme = useSyncExternalStore(subscribe, getTheme, serverTheme);
  useEffect(() => {
    const root = document.documentElement;
    if (theme === "system") delete root.dataset.pundiraTheme;
    else root.dataset.pundiraTheme = theme;
    return () => { delete root.dataset.pundiraTheme; };
  }, [theme]);
  return [theme, saveTheme] as const;
}

export function AccountSettings({ account, privateMode, demoMode, theme, setTheme }: {
  account?: SettingsAccount; privateMode: boolean; demoMode: boolean; theme: Theme; setTheme: (theme: Theme) => void;
}) {
  const router = useRouter();
  const confirmAction = useConfirmation();
  const [name, setName] = useState(account?.name ?? "");
  const [nameBusy, setNameBusy] = useState(false);
  const [nameNotice, setNameNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [logoutError, setLogoutError] = useState("");
  const provider = account?.google ? account.emailProvider ? "Google dan email" : "Google" : "Email";
  async function saveName(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!privateMode || demoMode || nameBusy) return;
    setNameBusy(true); setNameNotice(null);
    try {
      const form = new FormData(); form.set("name", name);
      const result = await updateDisplayName(form);
      setNameNotice(result);
      if (result.ok) { setName(result.name); router.refresh(); }
    } catch { setNameNotice({ok:false,message:"Nama belum dapat diperbarui. Coba lagi."}); }
    finally { setNameBusy(false); }
  }
  async function recovery() {
    if (!account?.email || busy || !privateMode || demoMode) return;
    if (!await confirmAction({title:"Kirim tautan pemulihan?",description:"Kami akan mengirim tautan pengaturan ulang kata sandi ke email akunmu.",confirmLabel:"Kirim tautan"})) return;
    setBusy(true); setNotice(null);
    try {
      const form = new FormData();
      form.set("email", account.email);
      setNotice(await requestPasswordRecovery(form));
    } catch { setNotice({ ok: false, message: "Belum berhasil mengirim tautan. Coba lagi." }); }
    finally { setBusy(false); }
  }
  return <div className="settings-grid">
    <section className="settings-card">
      <div className="settings-kicker">APLIKASI</div>
      <h2>Pasang Pundira</h2>
      <p className="settings-copy">Android: buka menu Chrome, pilih Pasang aplikasi atau Tambahkan ke layar utama. iPhone: buka Safari, ketuk Bagikan, lalu Tambahkan ke Layar Utama.</p>
      <p className="settings-copy">Pundira tetap memerlukan internet. Catatan keuangan privat tidak disimpan untuk penggunaan offline.</p>
    </section>
    <section className="settings-card settings-profile">
      <div className="settings-kicker">01 · AKUN</div>
      <h2>Profil akun</h2>
      {privateMode && account ? <>
        <div className="settings-identity">
          <div className="settings-avatar" aria-hidden="true">{(account.name || account.email || "P").slice(0, 1).toUpperCase()}</div>
          <div><strong>{account.name || "Akun Pundira"}</strong><span>{account.email || "Email tidak tersedia"}</span></div>
        </div>
        <form className="settings-name-form" onSubmit={saveName}><label className="field">Nama panggilan<input value={name} onChange={e=>setName(e.target.value)} required maxLength={80} autoComplete="name" placeholder="Masukkan nama panggilan"/></label><button className="primary-btn" type="submit" disabled={nameBusy||!name.trim()||name.trim()===account.name}>{nameBusy?"Menyimpan…":"Simpan nama"}</button>{nameNotice&&<p role={nameNotice.ok?"status":"alert"} className={`${nameNotice.ok?"settings-success":"form-error"} settings-toast`}><DashboardPundi mood={nameNotice.ok?"success":"danger"} className="toast-pundi"/>{nameNotice.message}</p>}</form>
        <dl className="settings-detail"><div><dt>Metode masuk</dt><dd>{provider}</dd></div><div><dt>Verifikasi email</dt><dd>{account.verified ? "Terverifikasi" : "Belum terverifikasi"}</dd></div></dl>
      </> : <p className="settings-copy">{demoMode ? "Kamu sedang melihat data contoh. Pengaturan akun tidak tersedia dalam mode demo." : "Data tersimpan di perangkat ini. Masuk ke akun privat untuk mengelola profil."}</p>}
    </section>
    <section className="settings-card">
      <div className="settings-kicker">02 · TAMPILAN</div>
      <h2>Preferensi tema</h2>
      <p className="settings-copy">Sesuaikan tampilan dashboard. Pilihan disimpan di browser ini.</p>
      <fieldset className="theme-choices"><legend className="sr-only">Tema dashboard</legend>
        {([{value:"system",label:"Sistem",symbol:"◐"},{value:"light",label:"Terang",symbol:"☀"},{value:"dark",label:"Gelap",symbol:"☾"}] as const).map(option =>
          <label key={option.value} className={"theme-choice"+(theme===option.value?" selected":"")}>
            <input type="radio" name="pundira-theme" value={option.value} checked={theme===option.value} onChange={()=>setTheme(option.value)}/>
            <span className="theme-icon" aria-hidden="true">{option.symbol}</span><span>{option.label}</span>
          </label>)}
      </fieldset>
    </section>
    <section className="settings-card">
      <div className="settings-kicker">03 · KEAMANAN</div>
      <h2>Kata sandi Pundira</h2>
      <p className="settings-copy">{account?.google && !account.emailProvider ? "Kamu menggunakan Google untuk masuk. Jika ingin juga masuk dengan email, buat kata sandi Pundira melalui tautan pemulihan. Jangan gunakan sandi Google." : "Kirim tautan pemulihan ke email akun untuk mengatur ulang kata sandi dengan aman."}</p>
      {privateMode && account?.email && !demoMode ? <><button className="cancel-btn settings-action" type="button" disabled={busy} onClick={()=>void recovery()}>{busy?"Mengirim tautan…":"Kirim tautan atur ulang sandi"}</button>{notice&&<p role={notice.ok?"status":"alert"} className={`${notice.ok?"settings-copy":"form-error"} settings-toast`}><DashboardPundi mood={notice.ok?"success":"danger"} className="toast-pundi"/>{notice.message}</p>}</> : <span className="settings-muted">Tersedia setelah masuk ke akun.</span>}
    </section>
    <section className="settings-card">
      <div className="settings-kicker">04 · SESI</div>
      <h2>Keluar dari Pundira</h2>
      <p className="settings-copy">Akhiri sesi pada perangkat ini. Catatan keuangan tetap tersimpan di akun.</p>
      {privateMode && account && !demoMode ? <><button className="settings-logout" type="button" onClick={async()=>{if(!await confirmAction({title:"Keluar dari Pundira?",description:"Sesi pada perangkat ini akan berakhir. Catatan keuanganmu tetap tersimpan.",confirmLabel:"Ya, keluar"}))return;setLogoutError("");const result=await signOut();if(result)setLogoutError(result.message);}}>Keluar dari akun</button>{logoutError&&<p role="alert" className="form-error">{logoutError}</p>}</> : <span className="settings-muted">Tidak ada sesi akun aktif.</span>}
    </section>
  </div>;
}
