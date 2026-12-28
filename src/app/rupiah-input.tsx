import { useState, type ComponentProps } from "react";
import { formatRupiahDigits, parseRupiahInput, rupiahInputError } from "@/lib/rupiah-input";

type Props = Omit<ComponentProps<"input">, "type"|"value"|"defaultValue"|"onChange"|"name"|"min"|"max"> & {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  name?: string;
  allowZero?: boolean;
};

export function RupiahInput({value,defaultValue="",onValueChange,name,allowZero=false,...props}:Props) {
  const [local,setLocal]=useState(defaultValue);
  const raw=value??local;
  const display=formatRupiahDigits(raw);
  function update(next:string) {
    if(value===undefined)setLocal(next);
    onValueChange?.(next);
  }
  return <><span className="rupiah-input-wrap"><span aria-hidden="true" className="rupiah-prefix">Rp</span><input {...props} type="text" inputMode="numeric" autoComplete="off" data-rupiah-input="" value={display}
    onChange={e=>{
      const input=e.currentTarget;
      const typed=input.value;
      const before=typed.slice(0,input.selectionStart??typed.length).replace(/\D/g,"").length;
      const next=parseRupiahInput(typed);
      const formatted=formatRupiahDigits(next);
      input.setCustomValidity(rupiahInputError(next,allowZero,!!props.required));
      update(next);
      if(formatted!==typed){
        input.value=formatted;
        let caret=0,count=0;
        while(caret<formatted.length&&count<before){if(/\d/.test(formatted[caret]))count++;caret++;}
        input.setSelectionRange(caret,caret);
      }
    }}
    onKeyDown={e=>{
      const input=e.currentTarget;
      const pos=input.selectionStart;
      if(pos===null||pos!==input.selectionEnd)return;
      if(e.key==="Backspace"&&display[pos-1]===".")input.setSelectionRange(pos-1,pos-1);
      if(e.key==="Delete"&&display[pos]===".")input.setSelectionRange(pos+1,pos+1);
    }}
    onPaste={e=>{
      const pasted=e.clipboardData.getData("text").trim();
      if(!/^(?:[0-9]+|[0-9]{1,3}(?:\.[0-9]{3})+)$/.test(pasted)){
        e.preventDefault();
        e.currentTarget.setCustomValidity("Masukkan rupiah bulat, misalnya 2.000.000.");
        e.currentTarget.reportValidity();
      }
    }}
    ref={node=>{if(node)node.setCustomValidity(rupiahInputError(raw,allowZero,!!props.required));}}
  /></span>{name&&<input type="hidden" name={name} value={raw}/>}</>;
}
