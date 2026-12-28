"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { passwordChecks } from "@/lib/supabase/auth-input";
import { signInWithEmail, signUpWithEmail, requestPasswordRecovery, completePasswordRecovery } from "./actions";
import { liquidPath, liquidSweep } from "./liquid";
import { Pundi } from "./pundi";
import "./auth.css";

const actions = {
  login: signInWithEmail, register: signUpWithEmail,
  forgot: requestPasswordRecovery, reset: completePasswordRecovery,
};
const copy = {
  login: ["Akun Pundira", "Selamat datang kembali.", "Masuk untuk melanjutkan perjalanan finansialmu.", "Masuk ke Pundira"],
  register: ["Mulai dari sini", "Rencanakan masa depanmu.", "Buat akun pribadi dan mulai kelola uang dengan lebih terarah.", "Buat akun"],
  forgot: ["Pemulihan akun", "Lupa kata sandi?", "Masukkan email yang kamu gunakan untuk mendaftar.", "Kirim tautan pemulihan"],
  reset: ["Pemulihan akun", "Buat kata sandi baru.", "Pilih sandi yang belum pernah kamu gunakan.", "Simpan kata sandi"],
  signupEmail: ["Verifikasi akun", "Periksa emailmu.", "Jika pendaftaran diterima, buka tautan verifikasi di emailmu.", "Kembali ke halaman masuk"],
  recoveryEmail: ["Pemulihan akun", "Periksa emailmu.", "Jika akun tersedia, ikuti tautan pemulihan di emailmu.", "Kembali ke halaman masuk"],
  verified: ["Verifikasi akun", "Email terverifikasi.", "Akunmu siap digunakan.", "Lanjut ke Pundira"],
  success: ["Pemulihan akun", "Kata sandi diperbarui.", "Silakan masuk dengan kata sandi baru.", "Masuk ke Pundira"],
};
type Screen = keyof typeof copy;

function Liquid({ register }: { register: boolean }) {
  const layer = useRef<SVGSVGElement>(null);
  const wave = useRef<SVGPathElement>(null);
  const previous = useRef(register);
  useEffect(() => {
    const svg = layer.current;
    if (!svg || previous.current === register) return;
    previous.current = register;
    if (!matchMedia("(min-width:761px) and (prefers-reduced-motion:no-preference)").matches) return;
    const start = performance.now();
    svg.classList.add("active");
    let frame: number;
    const tick = (now: number) => {
      const t = Math.max(0, Math.min(1, (now - start) / 1050));
      wave.current?.setAttribute("d", liquidPath(register ? t : 1-t, Math.sin(Math.PI*t), t));
      svg.children[0].setAttribute("d", liquidSweep(t, !register, true));
      svg.children[1].setAttribute("d", liquidSweep(t, !register));
      if (t < 1) frame = requestAnimationFrame(tick);
      else svg.classList.remove("active");
    };
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); svg.classList.remove("active"); };
  }, [register]);
  return <>
    <svg className="motion-defs" width="0" height="0" aria-hidden="true">
      <defs><clipPath id="pundi-liquid" clipPathUnits="objectBoundingBox">
        <path ref={wave} d={liquidPath(Number(register))}/>
      </clipPath></defs>
    </svg>
    <svg ref={layer} className="liquid-layer" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">
      <path className="liquid-ribbon"/><path className="liquid-band"/>
    </svg>
  </>;
}

function Brand({ mobile = false }) {
  return <div className={mobile ? "auth-brand mobilebrand" : "auth-brand"}>
    <Image src="/brand/pundira-symbol.png?v=3" width={43} height={43} alt=""/>
    <span>pundira<span style={{ color: "var(--brand-orange)" }}>.</span></span>
  </div>;
}

function GoogleMark() {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 18 18">
    <path fill="#4285F4" d="M17.64 9.205c0-.639-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.258h2.909c1.702-1.567 2.683-3.875 2.683-6.614Z"/>
    <path fill="#34A853" d="M9 18c2.43 0 4.468-.806 5.957-2.181l-2.91-2.258c-.805.54-1.836.859-3.047.859-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A9 9 0 0 0 9 18Z"/>
    <path fill="#FBBC05" d="M3.964 10.709A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.709V4.959H.957A9 9 0 0 0 0 9c0 1.452.348 2.827.957 4.041l3.007-2.332Z"/>
    <path fill="#EA4335" d="M9 3.58c1.321 0 2.508.454 3.441 1.346l2.582-2.581C13.463.892 11.426 0 9 0A9 9 0 0 0 .957 4.959l3.007 2.332C4.672 5.164 6.656 3.58 9 3.58Z"/>
  </svg>;
}

function BackArrow() {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20 12H4m7-7-7 7 7 7"/>
  </svg>;
}

const talk = {
  idle: "Hai! Aku teman finansialmu.", email: "Yuk, kita mulai dari emailmu.",
  typing: "Tenang, aku tidak membaca kata sandimu.", cover: "Ups, aku tutup mata dulu!",
  strong: "Mantap! Syarat sandinya sudah lengkap.", error: "Nggak apa-apa, coba lagi ya.",
  success: "Sip! Satu langkah lebih dekat.", wave: "Halo! Aku Pundi.",
};

export default function Auth({ initial, error = "", loggedOut, next = "/dashboard" }: {
  initial: Screen; error?: string; loggedOut?: boolean; next?: string;
}) {
  const [screen, setScreen] = useState(initial);
  const [message, setMessage] = useState(error);
  const [emailPending, setPending] = useState(false);
  const [googlePending, setGooglePending] = useState(false);
  const pending = emailPending || googlePending;
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [shown, setShown] = useState({ password: false, confirm: false });
  const [passwordFocused, setPasswordFocused] = useState(false);
  const [reaction, reactTo] = useState<keyof typeof talk>("idle");
  const [swap, setSwap] = useState(false);
  const previousScreen = useRef(screen);
  const heading = useRef<HTMLHeadingElement>(null);
  const alert = useRef<HTMLParagraphElement>(null);
  const register = screen === "register";
  const creating = register || screen === "reset";
  const status = !(screen in actions);
  const checks = passwordChecks(password, confirm);
  const valid = checks.every(rule => rule.met);
  const coverEyes = passwordFocused || shown.password || shown.confirm;
  const mode = status ? "success" : coverEyes ? "cover" : pending ? "wave" : message ? "error"
    : reaction === "typing" && creating && valid ? "strong" : reaction;
  const [step, title, desc, label] = copy[screen];

  useEffect(() => {
    if (previousScreen.current !== screen) {
      previousScreen.current = screen;
      heading.current?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }, [screen]);
  useEffect(() => {
    if (message) alert.current?.focus();
  }, [message]);
  useEffect(() => {
    const resume = () => setGooglePending(false);
    window.addEventListener("pageshow", resume);
    return () => window.removeEventListener("pageshow", resume);
  }, []);

  async function continueWithGoogle() {
    if (pending) return;
    setMessage("");
    setGooglePending(true);
    try {
      const response = await fetch("/auth/google", {
        method: "POST", redirect: "error", signal: AbortSignal.timeout(15000),
      });
      const url = response.headers.get("location");
      if (response.ok && url) {
        window.location.assign(url);
        return;
      }
      setMessage("Login Google belum tersedia. Coba lagi atau gunakan email.");
    } catch {
      setMessage("Tidak dapat terhubung. Periksa koneksi dan coba lagi.");
    }
    setGooglePending(false);
  }

  function go(target: Screen) {
    setSwap(register !== (target === "register") && target in actions);
    setPassword(""); setConfirm(""); setShown({ password: false, confirm: false });
    setPasswordFocused(false);
    reactTo("idle"); setMessage(""); setScreen(target);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !(screen in actions) || (creating && !valid)) return;
    const data = new FormData(event.currentTarget);
    setPending(true);
    try {
      const result = await actions[screen as keyof typeof actions](data);
      if (!result.ok) {
        if (screen === "reset") go("forgot");
        setMessage(result.message);
      } else if (screen === "login") {
        window.location.replace("/dashboard");
      } else {
        go(register ? "signupEmail" : screen === "forgot" ? "recoveryEmail" : "success");
      }
    } catch {
      setMessage("Koneksi bermasalah. Periksa jaringan dan coba lagi.");
    } finally {
      setPending(false);
    }
  }

  function mascot(id: string) {
    return <>
      <div className="mascot-host" data-mode={mode}>
        <button className="mascot-button" type="button" aria-label="Sapa Pundi"
          onClick={() => reactTo(reaction === "wave" ? "idle" : "wave")}>
          <Pundi id={id}/>
        </button>
      </div>
      <div className={id === "desktop" ? "mascot-caption" : undefined}>
        <span className="pundi-label">PUNDI</span><p className="mascot-talk">{talk[mode]}</p>
      </div>
    </>;
  }

  function passwordField(id: "password" | "confirm") {
    const first = id === "password";
    const name = first ? "Kata sandi" : "Konfirmasi kata sandi";
    return <div className="field">
      <label htmlFor={id}>{name}</label>
      <div className="passwordwrap">
        <input id={id} name={id} type={shown[id] ? "text" : "password"} required
          autoComplete={creating ? "new-password" : "current-password"}
          placeholder={first ? "Masukkan kata sandi" : "Ulangi kata sandi"}
          value={first ? password : confirm}
          onFocus={() => { setPasswordFocused(true); reactTo("typing"); }}
          onBlur={() => setPasswordFocused(false)}
          onChange={e => (first ? setPassword : setConfirm)(e.target.value)}/>
        <button type="button" className="show" aria-label={(shown[id] ? "Sembunyikan " : "Tampilkan ") + name.toLowerCase()}
          onClick={() => setShown({ ...shown, [id]: !shown[id] })}>{shown[id] ? "Tutup" : "Lihat"}</button>
      </div>
    </div>;
  }

  const emailStatus = screen === "signupEmail" || screen === "recoveryEmail";
  const switchTo = screen === "login" ? "register" : "login";
  return <div className="authV6">
    <main className={swap ? "wrapper swapping" : "wrapper"} onAnimationEnd={event => { if (event.target === heading.current?.parentElement) setSwap(false); }} data-position={register ? "register" : "login"}
      data-flow={status ? "status" : "form"} data-screen={screen}>
      {!status && <Liquid register={register}/>}
      <section className="hero" aria-label="Pundira">
        <div className="hero-top"><Brand/><span className="hero-tag">Keuangan pribadi</span></div>
        <div className="pitch"><h1>Pegang kendali<br/>atas <span>keuanganmu.</span></h1>
          <p>Catat pengeluaran, pantau anggaran, dan wujudkan target tabungan dari satu tempat.</p></div>
        <div className="stage pundi-stage"><div className="mascot-wrap">
          <span className="orbit orbit-1"/><span className="orbit orbit-2"/>{mascot("desktop")}
        </div></div>
        <div className="hero-bottom"><span><i/> Ruang finansialmu sendiri.</span><span>Pundi · Teman finansial</span></div>
      </section>
      <section className="auth" aria-label="Akun">
        <div className="authhead"><Brand mobile/>
          {!status && <><span>{screen === "login" ? "Belum punya akun?" : "Sudah punya akun?"}</span>
            <button className="outline" disabled={pending} onClick={() => go(switchTo)}>
              {screen === "login" ? "Daftar akun" : "Masuk"}
            </button></>}
        </div>
        <div className="form-area">
          <div className="mobile-pundi">{mascot("mobile")}</div>
          <div className="screen animate" key={screen}>
            <div className="step">{step}</div><h2 tabIndex={-1} ref={heading}>{title}</h2>
            <p className="desc">{desc}</p>{register && <p className="hint" style={{marginBottom:12}}>Dengan membuat akun, kamu menyetujui <Link href="/ketentuan" className="underline">Ketentuan penggunaan</Link> dan membaca <Link href="/privasi" className="underline">Kebijakan privasi</Link>.</p>}
            {status ? <button className={emailStatus ? "back-button" : "submit"} onClick={() => window.location.replace(screen === "verified" ? next : "/login")}>{emailStatus && <BackArrow/>}{label}</button>
              : <form onSubmit={submit} onInput={() => setMessage("")} aria-busy={pending}>
                {loggedOut && screen === "login" && !message && <p role="status">Kamu sudah keluar.</p>}
                {(screen === "login" || register) && <>
                  <button type="button" className="google-button" disabled={pending}
                    aria-busy={googlePending} onClick={continueWithGoogle}>
                    <GoogleMark/>
                    <span aria-live="polite">{googlePending ? "Menghubungkan ke Google…" : "Lanjutkan dengan Google"}</span>
                  </button>
                  <div className="email-divider">atau dengan email</div>
                </>}
                <fieldset disabled={pending} className="fields">
                  {screen !== "reset" && <div className="field"><label htmlFor="email">Alamat email</label>
                    <input id="email" name="email" type="email" required maxLength={254} autoComplete="email"
                      placeholder="nama@email.com" onFocus={() => reactTo("email")}/></div>}
                  {screen !== "forgot" && passwordField("password")}
                  {creating && <>
                    <div className="password-checklist">
                      <div className="rule-heading"><strong>Ketentuan kata sandi</strong>
                        <span aria-live="polite">{checks.filter(rule => rule.met).length}/{checks.length}</span></div>
                      <ul>{checks.map(rule => <li key={rule.label} className={rule.met ? "met" : ""}>
                        <i aria-hidden="true">✓</i><span>{rule.label}</span>
                        <span className="sr-only">{rule.met ? "Terpenuhi" : "Belum terpenuhi"}</span>
                      </li>)}</ul>
                      <div className="progress" aria-hidden="true">{checks.map(rule =>
                        <i key={rule.label} className={rule.met ? "on" : ""}/>)}</div>
                    </div>
                    {passwordField("confirm")}
                    {confirm && confirm !== password && <p className="hint confirmhint unmatched">Kata sandi belum cocok.</p>}
                  </>}
                  {screen === "login" && <div className="row"><span className="hint">Gunakan akun yang sudah terdaftar.</span>
                    <button type="button" className="linkbtn" onClick={() => go("forgot")}>Lupa kata sandi?</button></div>}
                </fieldset>
                <p className="error" role="alert" ref={alert} tabIndex={-1}>{message}</p>
                <button className="submit" type="submit" disabled={pending || (creating && !valid)}>{emailPending ? <><span className="auth-pending-spinner" aria-hidden="true"/> Memproses…</> : label}</button>
                {screen !== "login"
                  ? <button type="button" className="back-button" disabled={pending} onClick={() => go(switchTo)}>
                      <BackArrow/>Kembali ke halaman masuk
                    </button>
                  : <p className="switchline">Belum punya akun?{" "}
                      <button type="button" className="linkbtn" disabled={pending} onClick={() => go(switchTo)}>
                        Daftar sekarang
                      </button>
                    </p>}
              </form>}
          </div>
        </div>
        <div className="authfoot"><Link href="/">Kembali ke beranda</Link><span>© 2026 Pundira</span></div>
      </section>
    </main>
  </div>;
}
