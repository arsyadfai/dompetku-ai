import test from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const tokenA = process.env.PUNDIRA_FINANCIAL_TEST_USER_A_TOKEN;
const tokenB = process.env.PUNDIRA_FINANCIAL_TEST_USER_B_TOKEN;
const ready = Boolean(url && key && tokenA && tokenB);
const maxSafe = Number.MAX_SAFE_INTEGER;

function userClient(token) {
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

function assertOk(result, context) {
  assert.equal(result.error, null, `${context} should succeed`);
  return result.data;
}

function financialPayload(type, amount, description) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const value = (name) => parts.find((part) => part.type === name)?.value;
  return { type, amount, category: "Lainnya", description, date: `${value("year")}-${value("month")}-${value("day")}` };
}

test("Checkpoint B1 direct Data API isolates users and guards concurrent safe-integer writes", { skip: !ready }, async () => {
  const a = userClient(tokenA);
  const b = userClient(tokenB);
  const anon = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data: userA, error: userAError } = await a.auth.getUser(tokenA);
  const { data: userB, error: userBError } = await b.auth.getUser(tokenB);
  assert.equal(userAError, null);
  assert.equal(userBError, null);
  assert.ok(userA.user?.id && userB.user?.id);
  assert.notEqual(userA.user.id, userB.user.id, "test tokens must belong to separate staging users");

  // Refuse to touch existing financial data. These must be dedicated empty staging accounts.
  for (const [label, client] of [["A", a], ["B", b]]) {
    for (const table of ["transactions", "monthly_budgets", "savings_goals", "savings_contributions"]) {
      const { count, error } = await client.from(table).select("id", { count: "exact", head: true });
      assert.equal(error, null, `preflight ${label}/${table} should be readable`);
      assert.equal(count, 0, `dedicated staging user ${label} must have empty ${table}`);
    }
  }

  const created = { aTransactions: [], aBudgets: [], aGoals: [], aContributions: [], bGoals: [] };
  try {
    // Two individually valid values race for one owner/type aggregate; only one may commit.
    const attempts = await Promise.all([
      a.from("transactions").insert(financialPayload("income", maxSafe, `b1-overflow-${crypto.randomUUID()}`)).select("id").single(),
      a.from("transactions").insert(financialPayload("income", 1, `b1-overflow-${crypto.randomUUID()}`)).select("id").single(),
    ]);
    const accepted = attempts.filter((item) => item.error === null);
    const rejected = attempts.filter((item) => item.error !== null);
    assert.equal(accepted.length, 1, "exactly one concurrent write should be accepted");
    assert.equal(rejected.length, 1, "one concurrent write should be rejected");
    assert.equal(rejected[0].error.code, "22003", "the loser should report the aggregate safe-integer guard");
    created.aTransactions.push(accepted[0].data.id);
    assertOk(await a.from("transactions").delete().in("id", created.aTransactions), "overflow fixture cleanup");
    created.aTransactions.length = 0;

    const aTx = assertOk(await a.from("transactions").insert(financialPayload("expense", 1200, `b1-a-${crypto.randomUUID()}`)).select("id,user_id").single(), "A transaction insert");
    created.aTransactions.push(aTx.id);
    const aBudget = assertOk(await a.from("monthly_budgets").insert({ category: "Makanan", amount: 5000, month: "2026-12" }).select("id,user_id").single(), "A budget insert");
    created.aBudgets.push(aBudget.id);
    const aGoal = assertOk(await a.from("savings_goals").insert({ name: `B1 A ${crypto.randomUUID()}`, target_amount: 10000, target_date: "2027-01-31" }).select("id,user_id").single(), "A goal insert");
    created.aGoals.push(aGoal.id);
    const bGoal = assertOk(await b.from("savings_goals").insert({ name: `B1 B ${crypto.randomUUID()}`, target_amount: 10000, target_date: "2027-01-31" }).select("id,user_id").single(), "B goal insert");
    created.bGoals.push(bGoal.id);
    assert.equal(aTx.user_id, userA.user.id);
    assert.equal(aBudget.user_id, userA.user.id);
    assert.equal(aGoal.user_id, userA.user.id);
    assert.equal(bGoal.user_id, userB.user.id);

    const bRead = assertOk(await b.from("transactions").select("id").eq("id", aTx.id), "B filtered transaction read");
    assert.equal(bRead.length, 0, "B cannot read A's transaction through direct Data API");
    const forged = await b.from("transactions").insert({ ...financialPayload("income", 1, `b1-forged-${crypto.randomUUID()}`), user_id: userA.user.id });
    assert.ok(forged.error, "forged owner insert must be denied");
    assert.equal(forged.error.code, "42501", "forged owner should fail the database policy");
    const ownerChange = await a.from("transactions").update({ user_id: userB.user.id }).eq("id", aTx.id);
    assert.equal(ownerChange.error?.code, "42501", "owner is immutable even for the owner");

    const crossGoal = await a.from("savings_contributions").insert({ goal_id: bGoal.id, amount: 1, date: financialPayload("income", 1, "unused").date });
    assert.equal(crossGoal.error?.code, "23503", "composite FK rejects contribution to another user's goal");
    const contributionRace = await Promise.all([
      a.from("savings_contributions").insert({ goal_id: aGoal.id, amount: maxSafe, date: financialPayload("income", 1, "unused").date }).select("id").single(),
      a.from("savings_contributions").insert({ goal_id: aGoal.id, amount: 1, date: financialPayload("income", 1, "unused").date }).select("id").single(),
    ]);
    const acceptedContribution = contributionRace.filter((item) => item.error === null);
    const rejectedContribution = contributionRace.filter((item) => item.error !== null);
    assert.equal(acceptedContribution.length, 1, "exactly one same-goal concurrent contribution should be accepted");
    assert.equal(rejectedContribution.length, 1, "one same-goal concurrent contribution should be rejected");
    assert.equal(rejectedContribution[0].error.code, "22003", "contribution race loser should report overflow");
    created.aContributions.push(acceptedContribution[0].data.id);
    assertOk(await a.from("savings_contributions").delete().in("id", created.aContributions), "contribution race cleanup");
    created.aContributions.length = 0;
    const contribution = assertOk(await a.from("savings_contributions").insert({ goal_id: aGoal.id, amount: 15000, date: financialPayload("income", 1, "unused").date }).select("id,user_id").single(), "overfunded A contribution");
    created.aContributions.push(contribution.id);
    assert.equal(contribution.user_id, userA.user.id);

    const anonymousRead = await anon.from("transactions").select("id");
    assert.equal(anonymousRead.error?.code, "42501", "anonymous direct Data API read has no table grant");
    const anonymousInsert = await anon.from("monthly_budgets").insert({ category: "Makanan", amount: 1, month: "2026-12" });
    assert.equal(anonymousInsert.error?.code, "42501", "anonymous direct Data API write has no table grant");
  } finally {
    if (created.aContributions.length) await a.from("savings_contributions").delete().in("id", created.aContributions);
    if (created.aGoals.length) await a.from("savings_goals").delete().in("id", created.aGoals);
    if (created.bGoals.length) await b.from("savings_goals").delete().in("id", created.bGoals);
    if (created.aTransactions.length) await a.from("transactions").delete().in("id", created.aTransactions);
    if (created.aBudgets.length) await a.from("monthly_budgets").delete().in("id", created.aBudgets);
  }
});
