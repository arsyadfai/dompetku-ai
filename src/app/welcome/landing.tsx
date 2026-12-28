"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import type { FinancialDataMode } from "@/lib/financial-data-mode";
import { DashboardPundi } from "../dashboard-pundi";
import { ExpenseDonut } from "../expense-donut";
import { CinematicHero } from "./cinematic-hero";
import { motion, useReducedMotion } from "motion/react";
import "./landing.css";

export type View = "Ikhtisar" | "Anggaran" | "Target";
const views: View[] = ["Ikhtisar", "Anggaran", "Target"];
const months = [
  {label:"Jul",income:60,expense:45},{label:"Agu",income:74,expense:58},
  {label:"Sep",income:69,expense:46},{label:"Okt",income:84,expense:63},
  {label:"Nov",income:78,expense:54},{label:"Des",income:96,expense:58},
];
const features = [
  {n:"01",icon:"arrows",title:"Tahu ke mana uangmu pergi.",copy:"Catat pemasukan dan pengeluaran, kelompokkan kategori, lalu lihat arus kas yang nyata.",detail:"Transaksi · Buku besar · Laporan"},
  {n:"02",icon:"wallet",title:"Rencanakan, bukan menebak.",copy:"Atur batas pengeluaran setiap bulan untuk kategori yang penting bagimu.",detail:"Anggaran · Pemantauan kategori"},
  {n:"03",icon:"target",title:"Satu langkah ke tujuanmu.",copy:"Tentukan target, catat kontribusi, dan ikuti progres tabungan tanpa mencampurnya dengan arus kas.",detail:"Target tabungan · Progres"},
];
const faqs = [
  ["Apa itu Pundira?", "Pundira adalah aplikasi pencatatan dan perencanaan keuangan pribadi. Kamu bisa mencatat transaksi, menyusun anggaran, mengikuti target tabungan, serta melihat laporan."],
  ["Apakah Pundira terhubung ke rekening bank?", "Tidak. Saat ini transaksi dicatat secara manual. Kamu tetap memegang kendali atas catatan yang ingin dimasukkan."],
  ["Bagaimana data keuangan saya dipisahkan?", "Mode akun privat menggunakan autentikasi dan pembatasan akses per akun. Ringkasan keuangan privat dihitung di aplikasi, tanpa dikirim ke layanan AI eksternal."],
  ["Bisakah saya mencoba sebelum memakai akun?", "Pratinjau di halaman ini memakai data ilustrasi yang bisa kamu jelajahi tanpa login dan tidak menyimpan transaksi apa pun."],
];

export function Mark({name}:{name:string}) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    {name==="arrows"?<><path d="M4 7h15m-5-5 5 5-5 5M20 17H5m5-5-5 5 5 5"/></>:name==="wallet"?<><rect x="3" y="5" width="18" height="15" rx="2"/><path d="M3 10h18m-5 5h1M7 5V3h10v2"/></>:name==="target"?<><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></>:name==="shield"?<><path d="M12 3 21 7v5c0 6-9 10-9 10S3 18 3 12V7l9-4Z"/><path d="m8 12 3 3 5-6"/></>:<path d="M5 12h14m-6-6 6 6-6 6"/>}
  </svg>
}

export function Logo(){return <span className="lp-logo"><Image src="/brand/pundira-wordmark.png?v=3" alt="Pundira" width={676} height={195} priority/></span>}
export function Preview({view,setView}:{view:View;setView:(view:View)=>void}){
  return <div className="lp-preview-frame" id="pratinjau">
    <div className="lp-preview-top"><span><i/><i/><i/></span><span>pundira / workspace</span><span className="lp-preview-tag">DATA CONTOH</span></div>
    <div className="lp-preview-body">
      <div className="lp-preview-head"><div><span className="lp-micro">KEUANGAN PRIBADI</span><h2>{view}</h2></div><DashboardPundi mood={view==="Target"?"success":"wave"} className="lp-mini-pundi"/></div>
      <div className="lp-preview-tabs" role="group" aria-label="Pilih pratinjau fitur">{views.map(x=><button key={x} type="button" aria-pressed={view===x} className={view===x?"active":""} onClick={()=>setView(x)}>{x}</button>)}</div>
      <div className="lp-preview-content" key={view}>
      {view==="Ikhtisar"?<>
        <div className="lp-mini-metrics"><div className="lp-mini-hero"><span>Arus kas bulan ini</span><strong>Rp 2.050.000</strong><small>Desember · ilustrasi</small></div><div><span>Pemasukan</span><b>Rp 5,2 jt</b><span>Pengeluaran</span><b className="lp-orange-text">Rp 3,15 jt</b></div></div>
        <div className="lp-preview-charts"><div className="lp-mini-chart"><div className="lp-mini-chart-head"><b>Arus kas</b><div><i/> Masuk <i/> Keluar</div></div><div className="lp-bars" aria-label="Ilustrasi grafik pemasukan dan pengeluaran enam bulan">{months.map(m=><div key={m.label}><span><i style={{height:m.income+"%"}}/><i style={{height:m.expense+"%"}}/></span><small>{m.label}</small></div>)}</div></div><div className="lp-preview-donut"><b>Pengeluaran per kategori</b><ExpenseDonut compact entries={[["Makanan",1200000],["Transportasi",450000],["Tagihan",1500000]]}/></div></div>
      </>:view==="Anggaran"?<>
        <div className="lp-preview-highlight"><span>Batas bulan ini</span><strong>Rp 3.500.000</strong><small>Rp 350.000 tersisa</small></div>
        <div className="lp-mini-list">{[["Makanan","Rp 1,2 jt / 1,5 jt",80],["Transportasi","Rp 450 rb / 600 rb",75],["Tagihan","Rp 1,5 jt / 1,4 jt",100]].map(([name,value,pct])=><div className="lp-mini-row" key={name}><div><b>{name}</b><span>{value}</span></div><i><em className={pct===100?"warning":""} style={{width:pct+"%"}}/></i></div>)}</div>
      </>:<>
        <div className="lp-preview-highlight"><span>Target dana darurat</span><strong>Rp 6.000.000</strong><small>60% dari target Rp 10 juta</small></div>
        <div className="lp-mini-list">{[["Dana darurat","60%",60],["Liburan","42%",42],["Laptop baru","100% · tercapai",100]].map(([name,value,pct])=><div className="lp-mini-row" key={name}><div><b>{name}</b><span>{value}</span></div><i><em style={{width:pct+"%"}}/></i></div>)}</div>
      </>}
      </div>
      <div className="lp-preview-bottom"><span><i/> Ilustrasi fitur · tidak menyimpan data</span><span>0{views.indexOf(view)+1} / 03</span></div>
    </div>
  </div>
}

export default function Landing({mode,variant="classic"}:{mode:FinancialDataMode;variant?:"classic"|"cinematic"}){
  const [previewView,setPreviewView]=useState<View>("Ikhtisar");
  const cinematic=variant==="cinematic";
  const reduced=useReducedMotion();
  const auth=mode==="supabase";
  const cta=auth?"/login?mode=register":"/dashboard";
  const ctaText=auth?"Mulai kelola uangmu":mode==="demo"?"Buka demo Pundira":"Buka Pundira";
  return <div className={`landing${cinematic?" landing-cinematic":""}`}>
    <header className="lp-nav"><div className="lp-container lp-nav-inner">
      <a href="#top" className="lp-brand" aria-label="Pundira, kembali ke awal"><Logo/></a>
      <nav className="lp-nav-links" aria-label="Navigasi landing"><a href="#fitur">Fitur</a><a href="#cara-kerja">Cara kerja</a><a href="#privasi">Privasi</a></nav>
      <div className="lp-nav-actions">{auth&&<Link className="lp-login" href="/login">Masuk</Link>}<Link href={cta} className="lp-button lp-button-small">{auth?"Buat akun":mode==="demo"?"Buka demo":"Buka aplikasi"} <Mark name="arrow"/></Link></div>
    </div></header>
    <main id="top">
      {cinematic?<><CinematicHero cta={cta} ctaText={ctaText} onPreview={setPreviewView}/><section className="lp-cinematic-preview lp-container"><motion.div initial={reduced?false:{opacity:0,y:16}} whileInView={{opacity:1,y:0}} viewport={{once:true,amount:.25}} transition={{duration:.5}} className="lp-cinematic-preview-copy"><span className="lp-kicker">01 / JELAJAHI PUNDIRA</span><h2>Lebih dari sekadar angka.</h2><p>Pilih tab Ikhtisar, Anggaran, atau Target untuk merasakan cara kerja Pundira dengan data ilustrasi. Tidak ada transaksi yang disimpan.</p><div className="lp-cinematic-badges"><span>✓ Tanpa koneksi bank</span><span>✓ Data terpisah per akun</span></div></motion.div><div className="lp-hero-visual"><div className="lp-visual-label"><span>RUANG FINANSIAL</span><span>PRATINJAU INTERAKTIF ↘</span></div><Preview view={previewView} setView={setPreviewView}/><div className="lp-visual-caption"><span><i/> Semua angka di pratinjau adalah fiktif.</span></div></div></section></>:<section className="lp-hero lp-container">
        <div className="lp-hero-text">
          <div className="lp-eyebrow"><span/> TEMAN FINANSIAL PRIBADIMU</div>
          <h1>Kenali uangmu.<br/><span>Tentukan<br className="lp-desktop-break"/> arahmu.</span></h1>
          <p>Ambil kendali atas keuangan, satu catatan dalam satu waktu. Catat transaksi, atur anggaran, dan wujudkan tujuan dengan Pundira.</p>
          <div className="lp-hero-actions"><Link href={cta} className="lp-button">{ctaText} <Mark name="arrow"/></Link><a className="lp-outline" href="#pratinjau">Jelajahi pratinjau <span aria-hidden="true">↓</span></a></div>
          <div className="lp-facts"><span>✓ Tanpa koneksi bank</span><span>✓ Data privat per akun</span></div>
        </div>
        <div className="lp-hero-visual"><div className="lp-visual-label"><span>01 / RUANG FINANSIAL</span><span>COBA TAB DI BAWAH ↘</span></div><Preview view={previewView} setView={setPreviewView}/><div className="lp-visual-caption"><span><i/> Semua angka di pratinjau adalah fiktif.</span><span>DIRANCANG UNTUK KEHIDUPAN NYATA.</span></div></div>
      </section>}
      <div className="lp-strip"><div className="lp-container"><span>CATAT</span><i/><span>RENCANAKAN</span><i/><span>CAPAI</span><i/><span className="lp-strip-last">SESUAI LANGKAHMU SENDIRI</span></div></div>
      <section id="fitur" className="lp-section lp-container">
        <div className="lp-section-head"><div><span className="lp-kicker">01 / FITUR UTAMA</span><h2>Lebih jelas hari ini.<br/>Lebih siap untuk esok.</h2></div><p>Semua yang kamu butuhkan untuk memahami kondisi keuanganmu, tanpa istilah yang rumit.</p></div>
        <div className="lp-feature-grid">{features.map(f=><article key={f.n} className="lp-feature"><div className="lp-feature-top"><div className="lp-icon"><Mark name={f.icon}/></div><span>{f.n}</span></div><h3>{f.title}</h3><p>{f.copy}</p><div className="lp-feature-foot">{f.detail}</div></article>)}</div>
      </section>
      <section id="cara-kerja" className="lp-workspace lp-container">
        <div className="lp-pundi-panel"><span className="lp-kicker">02 / KENALAN DENGAN PUNDI</span><div className="lp-big-pundi"><DashboardPundi mood="wave"/></div><h2>Hai, aku Pundi!</h2><p>Teman kecil untuk langkah finansial besarmu.</p></div>
        <div className="lp-steps"><span className="lp-kicker">MULAI DALAM 3 LANGKAH</span><h2>Mulai kecil.<br/>Lakukan secara konsisten.</h2>{[["Buat akun","Masuk dengan email atau Google."],["Catat transaksi pertama","Masukkan nominal, kategori, tanggal, dan deskripsi."],["Lihat perkembanganmu","Pantau arus kas, anggaran, dan target tabungan."]].map(([title,copy],i)=><div key={title} className="lp-step"><span>0{i+1}</span><div><h3>{title}</h3><p>{copy}</p></div></div>)}</div>
      </section>
      <section id="privasi" className="lp-section lp-container"><div className="lp-privacy"><div className="lp-privacy-mark"><Mark name="shield"/></div><div><span className="lp-kicker">03 / KENDALI ADA PADAMU</span><h2>Keuanganmu tetap milikmu.</h2><p>Catatan akun privat dipisahkan berdasarkan pengguna. Analisis keuangan privat dihitung di aplikasi, tanpa mengirim catatanmu ke layanan AI eksternal.</p></div><div className="lp-privacy-list"><span>✓ Akses akun terautentikasi</span><span>✓ Data terpisah per pengguna</span><span>✓ Pencatatan manual</span></div></div></section>
      <section className="lp-faq lp-container"><div><span className="lp-kicker">04 / PERTANYAAN UMUM</span><h2>Yang mungkin ingin<br/>kamu ketahui.</h2></div><div className="lp-faq-list">{faqs.map(([q,a])=><details key={q}><summary>{q}<span aria-hidden="true">+</span></summary><p>{a}</p></details>)}</div></section>
      <section className="lp-container lp-final"><div><span className="lp-kicker">MULAI DARI SEKARANG</span><h2>Satu catatan.<br/>Satu langkah lebih dekat.</h2><Link href={cta} className="lp-button lp-final-button">{ctaText} <Mark name="arrow"/></Link></div><DashboardPundi mood="success" className="lp-final-pundi"/></section>
    </main>
    <footer className="lp-footer lp-container"><Logo/><span>© 2026 Pundira · Keuangan pribadi</span><a href="#top">Kembali ke atas ↑</a><a href="#privasi">Informasi privasi</a></footer>
  </div>
}
