"use client";

import { useRef } from "react";
import Link from "next/link";
import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { DashboardPundi } from "../dashboard-pundi";

type PreviewView = "Ikhtisar" | "Anggaran" | "Target";
export function CinematicHero({cta,ctaText,onPreview}:{cta:string;ctaText:string;onPreview:(view:PreviewView)=>void}){
  const stage=useRef<HTMLElement>(null);
  const reduced=useReducedMotion();
  const {scrollYProgress}=useScroll({target:stage,offset:["start start","end start"]});
  const brandY=useTransform(scrollYProgress,[0,1],[0,-74]);
  const pundiY=useTransform(scrollYProgress,[0,1],[0,48]);
  const cardY=useTransform(scrollYProgress,[0,1],[0,-26]);
  return <section className="lp-cinematic-stage" ref={stage} aria-labelledby="cinematic-title">
    <div className="lp-cinematic-scene">
      <div className="lp-cinematic-grid" aria-hidden="true"/>
      <div className="lp-cinematic-orbit o1" aria-hidden="true"/><div className="lp-cinematic-orbit o2" aria-hidden="true"/>
      <div className="lp-cinematic-meta"><span><i/> KEUANGAN PRIBADI</span><span>RUANG FINANSIALMU SENDIRI · 01</span></div>
      <motion.div className="lp-cinematic-word" style={{y:reduced?0:brandY}} aria-hidden="true">pundira<span>.</span></motion.div>
      <motion.div className="lp-cinematic-character" style={{y:reduced?0:pundiY}}>
        <div className="lp-pundi-platform" aria-hidden="true"/>
        <DashboardPundi mood="wave" className="lp-cinematic-pundi"/>
        <span className="lp-character-caption">PUNDI · TEMAN FINANSIALMU</span>
      </motion.div>
      <motion.div style={{y:reduced?0:cardY}} className="lp-float-position lp-float-balance">
        <a href="#pratinjau" className="lp-float-card" onClick={()=>onPreview("Ikhtisar")} aria-label="Lihat ilustrasi arus kas">
          <div className="lp-float-label"><span>ARUS KAS BULAN INI</span><span>↗</span></div>
          <strong>Rp 2.050.000</strong><small>↑ Pemasukan lebih besar dari pengeluaran</small>
          <div className="lp-float-chart" aria-hidden="true">{[18,32,26,42,35,49,45,61].map((v,i)=><i key={i} style={{height:v+"%"}}/>)}</div>
        </a>
      </motion.div>
      <motion.div style={{y:reduced?0:cardY}} className="lp-float-position lp-float-target">
        <a href="#pratinjau" className="lp-float-card" onClick={()=>onPreview("Target")} aria-label="Lihat ilustrasi target tabungan">
          <div className="lp-float-label"><span>TARGET TABUNGAN</span><span>↗</span></div><strong>60<span>%</span></strong><small>Dana darurat · Rp 6 juta / 10 juta</small><div className="lp-float-track"><i style={{width:"60%"}}/></div>
        </a>
      </motion.div>
      <motion.div style={{y:reduced?0:cardY}} className="lp-float-position lp-float-budget">
        <a href="#pratinjau" className="lp-float-card" onClick={()=>onPreview("Anggaran")} aria-label="Lihat ilustrasi anggaran">
          <div className="lp-float-label"><span>SISA ANGGARAN</span><span>↗</span></div><strong>Rp 350.000</strong><small>Rencanakan dengan lebih terarah</small><div className="lp-float-track"><i className="lp-float-orange" style={{width:"90%"}}/></div>
        </a>
      </motion.div>
      <div className="lp-cinematic-copy"><span className="lp-cinematic-tag"><i/> SATU CATATAN, SATU LANGKAH</span><h1 id="cinematic-title">Kenali uangmu.<br/>Tentukan arahmu.</h1><p>Catat, rencanakan, dan capai tujuanmu. Keuangan pribadi yang lebih terarah, bersama Pundi.</p><div className="lp-cinematic-actions"><Link href={cta} className="lp-button">{ctaText} <span aria-hidden="true">↗</span></Link><a href="#pratinjau" className="lp-cinematic-link">Jelajahi <span aria-hidden="true">↓</span></a></div></div>
      <div className="lp-cinematic-foot"><span>Semua angka di hero adalah ilustrasi.</span><span>SCROLL UNTUK MENJELAJAHI ↓</span></div>
    </div>
  </section>
}
