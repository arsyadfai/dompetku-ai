export function Pundi({id,dashboardMood}:{id:string;dashboardMood?:"wave"|"question"|"danger"|"success"}) {
 return <svg className="pundi-svg" viewBox="0 0 340 310" role="img" aria-label="Pundi, maskot dompet hijau Pundira" xmlns="http://www.w3.org/2000/svg">
<defs><linearGradient id={`bodyFill-${id}`} x1="0" x2="1" y1="0" y2="1"><stop stopColor="#90cbb2"/><stop offset="0.52" stopColor="#529d7d"/><stop offset="1" stopColor="#21654e"/></linearGradient><linearGradient id={`flapFill-${id}`} x1="0" x2="0.8" y1="0" y2="1"><stop stopColor="#c7e8ce"/><stop offset="1" stopColor="#75bb9c"/></linearGradient><linearGradient id={`coinFill-${id}`} x1="0.15" x2=".75" y1="0" y2="1"><stop stopColor="#ffe8b8"/><stop offset=".48" stopColor="#e6aa69"/><stop offset="1" stopColor="#ad6745"/></linearGradient></defs>
<ellipse className="pundi-shadow" cx="170" cy="278" rx="91" ry="13" fill="#09291e" opacity=".33"/>
<g className="pundi-coin coin-left"><circle cx="66" cy="54" r="22" fill="#a85638"/><circle cx="63" cy="51" r="22" fill={`url(#coinFill-${id})`} stroke="#efcf96" strokeWidth="2"/><circle cx="63" cy="51" r="15" fill="none" stroke="#ae7750" strokeWidth="1.4"/><path d="M59 43h6a4 4 0 0 1 0 8h-6m0-8v16m4-8 6 8" fill="none" stroke="#955838" strokeWidth="2.5" strokeLinecap="round"/></g>
<g className="pundi-coin coin-right"><circle cx="279" cy="99" r="17" fill="#a85638"/><circle cx="277" cy="96" r="17" fill={`url(#coinFill-${id})`} stroke="#f0d2a4" strokeWidth="1.5"/><path d="M271 88h6a4 4 0 0 1 0 8h-6m0-8v16m4-8 6 8" fill="none" stroke="#925b3c" strokeWidth="2" strokeLinecap="round"/></g>
<g className="pundi-body">
<path d="M122 244c-8 0-15 6-19 13l-7 14c-2 6 1 10 8 10h29c6 0 8-5 8-12v-23m76-2c8 0 15 6 19 13l7 14c2 6-1 10-8 10h-29c-6 0-8-5-8-12v-23" fill="#32765c" stroke="#163f32" strokeWidth="4" strokeLinejoin="round"/>
<path d="M87 117c-12-10-32-6-36 10-4 15 8 28 23 30m177-39c12-10 32-6 36 10 4 15-8 28-23 30" fill="none" stroke="#32765c" strokeWidth="15" strokeLinecap="round"/>
<path d="M91 92v-7c0-16 16-31 34-31h86c24 0 39 19 39 41v19" fill="#194f40" stroke="#153c31" strokeWidth="4"/>
<rect x="112" y="69" width="123" height="58" rx="12" fill="#f4d59a" transform="rotate(-10 174 98)" stroke="#bc8756" strokeWidth="3"/>
<path d="M137 82h46" stroke="#d3a566" strokeWidth="4" strokeLinecap="round" transform="rotate(-10 174 98)"/>
<path d="M90 106c0-17 14-30 30-30h113c26 0 36 15 36 36v107c0 21-16 37-37 37H116c-22 0-38-16-38-38V121c0-7 5-15 12-15z" fill="#1b4b3a" stroke="#143b30" strokeWidth="4"/>
<rect x="77" y="98" width="179" height="151" rx="29" fill={`url(#bodyFill-${id})`} stroke="#194c3a" strokeWidth="4"/>
<path d="M88 111c2-11 16-15 29-15h108c13 0 21 8 21 19v17c-4 21-35 35-75 35-39 0-72-13-78-34z" fill={`url(#flapFill-${id})`} stroke="#31745a" strokeWidth="3"/>
<path d="M98 117h132" stroke="#eef9e2" strokeWidth="3" strokeLinecap="round" opacity=".7"/>
<path d="M89 207v9c0 12 10 21 22 21h108c13 0 21-8 21-19" stroke="#d6e8cc" strokeWidth="2" strokeDasharray="5 7" fill="none" opacity=".75"/>
<g className="eyes">
 <ellipse cx="140" cy="185" rx="16" ry="20" fill="#fff9e9"/><ellipse cx="196" cy="185" rx="16" ry="20" fill="#fff9e9"/>
 <g className="pupils"><ellipse cx="144" cy="187" rx="7" ry="10" fill="#133c30"/><ellipse cx="200" cy="187" rx="7" ry="10" fill="#133c30"/><circle cx="146" cy="181" r="2" fill="#fff"/><circle cx="202" cy="181" r="2" fill="#fff"/></g>
</g>
<g className="closed-eyes" fill="none" stroke="#173e32" strokeWidth="4" strokeLinecap="round"><path d="M128 188q12 10 24 0M184 188q12 10 24 0"/></g>
<ellipse cx="117" cy="210" rx="10" ry="5" fill="#de8d72" opacity=".88"/><ellipse cx="218" cy="210" rx="10" ry="5" fill="#de8d72" opacity=".88"/>
<path className="smile" d="M156 210q12 15 24 0" stroke="#163f32" strokeWidth="4" fill="none" strokeLinecap="round"/>
{dashboardMood==="question"&&<g className="pundi-question-face" fill="none" stroke="#173e32" strokeWidth="3.5" strokeLinecap="round"><ellipse cx="169" cy="215" rx="5" ry="6"/><path d="M129 163q11-7 22-2M187 159q11-8 21 1"/></g>}
{dashboardMood==="danger"&&<g fill="none" stroke="#173e32" strokeWidth="4" strokeLinecap="round"><path d="M128 163l22 6M187 169l22-6"/></g>}
<path className="worry" d="M158 218q10-10 20 0" stroke="#163f32" strokeWidth="4" fill="none" strokeLinecap="round"/>
<g className="cover-hands" fill="#86c3a6" stroke="#2a6a51" strokeWidth="3" strokeLinejoin="round"><path d="M99 181c-8-17-2-26 5-26 7 0 13 9 14 17l3-9c3-9 10-8 13-4l5 14 6-8c5-5 13-1 12 5l-4 21c-6 13-19 17-29 10z"/><path d="M237 181c8-17 2-26-5-26-7 0-13 9-14 17l-3-9c-3-9-10-8-13-4l-5 14-6-8c-5-5-13-1-12 5l4 21c6 13 19 17 29 10z"/></g>
<path d="M243 151h23c9 0 15 7 15 16v17c0 9-6 16-15 16h-23c-9 0-15-7-15-16v-17c0-9 6-16 15-16z" fill="#3b8666" stroke="#1c5140" strokeWidth="3"/>
<circle cx="256" cy="176" r="8" fill="#e9af80" stroke="#b56d4c" strokeWidth="2"/>
<g className="pundi-thumbs" aria-hidden="true">
<path d="M245 184q9-18 20-20l12-17-2-19c-1-9 7-14 13-8 5 5 6 16 8 24l11-2c9-1 14 6 12 13l-5 24c-1 8-7 15-16 15h-26q-12 0-19-10z" fill="#c7e8ce" stroke="#235b47" strokeWidth="3.6" strokeLinejoin="round"/>
<path d="M257 169h14v26h-15q-10 0-10-11v-4q0-11 11-11z" fill="#377f61" stroke="#235b47" strokeWidth="3"/>
<path d="M296 154h13m-13 10h12m-13 10h10" stroke="#77ac90" strokeWidth="2.4" strokeLinecap="round"/>
</g><g className="success-rays" fill="none" stroke="#e6a285" strokeWidth="3" strokeLinecap="round"><path d="M306 111l10-10m-5 18 15-2m-29-16 2-13"/></g>
{dashboardMood==="wave"&&<g className="pundi-wave-hand" fill="#c7e8ce" stroke="#235b47" strokeWidth="3.5" strokeLinejoin="round"><path d="M255 166q5-14 15-23l8-8-4-25c-1-5 3-10 7-8 4 1 5 8 8 17l3-25c1-7 9-7 10 0l-1 25 9-17c3-6 10-3 9 3l-7 19 11-8c6-4 11 3 5 8l-16 15c-2 14-9 28-19 32l-27 4z"/><path d="M265 152l15 17-5 12-22-7z" fill="#377f61"/></g>}
</g></svg>
}
