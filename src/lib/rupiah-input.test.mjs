import {test} from "node:test";
import assert from "node:assert/strict";
import {formatRupiahDigits,parseRupiahInput,rupiahInputError} from "./rupiah-input.ts";
test("rupiah grouping leaves API digits unchanged",()=>{
  for(const digits of ["0","1","999","1000","2000000","9007199254740991"]){
    assert.equal(parseRupiahInput(formatRupiahDigits(digits)),digits);
  }
  assert.equal(formatRupiahDigits("2000000"),"2.000.000");
  assert.equal(parseRupiahInput("0002"),"2");
});
test("rupiah amount limits and invalid text",()=>{
  assert.equal(rupiahInputError("0",true),"");
  assert.notEqual(rupiahInputError("0"),"");
  assert.notEqual(rupiahInputError(""),"");
  assert.equal(rupiahInputError("",false,false),"");
  assert.equal(rupiahInputError("9007199254740991"),"");
  for(const value of ["9007199254740992","-100","2,50","1e6","abc"]){
    assert.notEqual(rupiahInputError(parseRupiahInput(value)),"");
  }
});
