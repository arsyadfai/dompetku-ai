const clamp=(v:number,min:number,max:number)=>Math.min(max,Math.max(min,v));
export function liquidPath(mix:number,pulse=0,phase=0){
 mix=clamp(mix,0,1);pulse=clamp(pulse,0,1);
 const L=.07*mix+.10*pulse*mix,R=.07*(1-mix)+.10*pulse*(1-mix);
 const sway=.028*pulse*Math.sin(phase*Math.PI*2);
 const left=(k:number)=>clamp(L*k+sway*mix,0,.25),right=(k:number)=>clamp(1-R*k+sway*(1-mix),.75,1);
 const f=(n:number)=>n.toFixed(4);
 return 'M'+f(left(.35))+' 0 L'+f(right(.35))+' 0 C'+f(right(.06))+' .14 '+f(right(1.3))+' .22 '+f(right(.85))+' .34 C'+f(right(.14))+' .46 '+f(right(.08))+' .55 '+f(right(.65))+' .67 C'+f(right(1.7))+' .79 '+f(right(.1))+' .91 '+f(right(.35))+' 1 L'+f(left(.35))+' 1 C'+f(left(.1))+' .91 '+f(left(1.7))+' .79 '+f(left(.65))+' .67 C'+f(left(.08))+' .55 '+f(left(.14))+' .46 '+f(left(.85))+' .34 C'+f(left(1.3))+' .22 '+f(left(.06))+' .14 '+f(left(.35))+' 0 Z';
}
function smooth(v:number){const t=clamp(v,0,1);return t*t*(3-2*t);}
export function liquidSweep(t:number,reverse=false,ribbon=false){
  t=clamp(t,0,1); const fwd=-270+1600*smooth(t/.53); const back=Math.min(fwd-130,-420+1850*smooth((t-.24)/.76));
  const amp=150*Math.pow(Math.sin(Math.PI*t),.7);
  const drift=Math.sin(t*Math.PI*3)*amp*.3;
  const r=fwd+(ribbon?52:0),l=back-(ribbon?48:0);
  const x=(v:number)=>(reverse?1000-v:v).toFixed(2);
  return 'M'+x(l)+' 0 L'+x(r)+' 0 C'+x(r+amp*.82)+' 125 '+x(r-amp*.77)+' 230 '+x(r+amp*.24)+' 335 C'+x(r+amp*.89+drift)+' 435 '+x(r+amp*.89)+' 555 '+x(r-amp*.38)+' 660 C'+x(r-amp*.91)+' 785 '+x(r+amp*.75)+' 921 '+x(r)+' 1000 L'+x(l)+' 1000 C'+x(l-amp*.72)+' 900 '+x(l+amp*.92)+' 775 '+x(l+amp*.3)+' 660 C'+x(l-amp*1.05-drift)+' 535 '+x(l-amp*.8)+' 435 '+x(l+amp*.3)+' 335 C'+x(l+amp*.84)+' 230 '+x(l-amp*.88)+' 110 '+x(l)+' 0 Z';
}
