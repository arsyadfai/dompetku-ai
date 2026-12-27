import test from "node:test";
import assert from "node:assert/strict";
import { passwordChecks, validNewPassword, parseCredentials } from "./supabase/auth-input.ts";

test("Registration and reset require every visible rule, including exact confirmation", () => {
  for (const value of ["Abcdef1!", "Ab1!" + "x".repeat(124)]) {
    assert.equal(validNewPassword(value, value), true);
    assert.equal(validNewPassword(value, null), false);
    assert.equal(validNewPassword(value, value + " "), false);
  }
  for (const value of ["Abcde1!", "Ab1!" + "x".repeat(125), "abcdef1!", "ABCDEF1!", "Abcdefg!", "Abcdef1 ", "Abcdef1é"]) {
    assert.equal(passwordChecks(value, value).some(rule => !rule.met), true);
    assert.equal(validNewPassword(value, value), false);
  }
  assert.equal(validNewPassword(null, null), false);
});

test("Existing users can still sign in without a symbol or confirmation", () => {
  const data = new FormData();
  data.set("email", "member@example.invalid");
  data.set("password", "lowercase");
  assert.ok(parseCredentials(data));
  assert.equal(validNewPassword(data.get("password"), data.get("confirm")), false);
});
