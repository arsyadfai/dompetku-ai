import test from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const tokenA = process.env.PUNDIRA_FINANCIAL_TEST_USER_A_TOKEN;
const tokenB = process.env.PUNDIRA_FINANCIAL_TEST_USER_B_TOKEN;
const projectRef = process.env.PUNDIRA_FINANCIAL_TEST_PROJECT_REF;
const userAId = process.env.PUNDIRA_FINANCIAL_TEST_USER_A_ID;
const userBId = process.env.PUNDIRA_FINANCIAL_TEST_USER_B_ID;
const ready = Boolean(url && key && tokenA && tokenB && projectRef && userAId && userBId);

function userClient(token) {
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

function remember(result, target) {
  const rows = Array.isArray(result.data) ? result.data : result.data ? [result.data] : [];
  for (const row of rows) if (row?.id !== undefined && row?.id !== null) target.push(row.id);
}

async function trackedInsert(query, target, context) {
  const result = await query;
  remember(result, target);
  assert.equal(result.error, null, `${context} should succeed`);
  return result.data;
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

test("Checkpoint B1 direct staging Data API enforces ownership, column grants, and aggregate guards", { skip: !ready }, async () => {
  assert.match(projectRef, /^[a-z0-9]{20}$/, "staging project ref must be explicit");
  const configuredUrl = new URL(url);
  assert.equal(configuredUrl.protocol, "https:", "financial QA requires HTTPS staging");
  assert.equal(configuredUrl.hostname, `${projectRef}.supabase.co`, "URL must point to the declared staging project");
  assert.equal(configuredUrl.pathname, "/", "unexpected project URL path");

  const a = userClient(tokenA);
  const b = userClient(tokenB);
  const anon = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data: userA, error: userAError } = await a.auth.getUser(tokenA);
  const { data: userB, error: userBError } = await b.auth.getUser(tokenB);
  assert.equal(userAError, null);
  assert.equal(userBError, null);
  assert.equal(userA.user?.id, userAId, "A token must match the declared dummy user id");
  assert.equal(userB.user?.id, userBId, "B token must match the declared dummy user id");
  assert.notEqual(userA.user.id, userB.user.id, "dummy tokens must belong to separate users");
  assert.equal(userA.user.app_metadata?.pundira_qa, "financial-b1", "A must carry the admin-set B1 dummy-account marker");
  assert.equal(userB.user.app_metadata?.pundira_qa, "financial-b1", "B must carry the admin-set B1 dummy-account marker");

  // Refuse to touch existing financial data. These must be dedicated empty staging accounts.
  for (const [label, client] of [["A", a], ["B", b]]) {
    for (const table of ["transactions", "monthly_budgets", "savings_goals", "savings_contributions"]) {
      const { count, error } = await client.from(table).select("id", { count: "exact", head: true });
      assert.equal(error, null, `preflight ${label}/${table} should be readable`);
      assert.equal(count, 0, `dedicated staging user ${label} must have empty ${table}`);
    }
  }

  const made = {
    aTransactions: [], bTransactions: [], aBudgets: [], bBudgets: [],
    aGoals: [], bGoals: [], aContributions: [], bContributions: [],
  };
  try {
    // Each batch sums to 9 quadrillion; both together exceed the safe integer limit.
    const transactionBatches = await Promise.all([
      a.from("transactions").insert([
        financialPayload("income", 4_500_000_000_000_000, `b1-race-a1-${crypto.randomUUID()}`),
        financialPayload("income", 4_500_000_000_000_000, `b1-race-a2-${crypto.randomUUID()}`),
      ]).select("id"),
      a.from("transactions").insert([
        financialPayload("income", 4_500_000_000_000_000, `b1-race-b1-${crypto.randomUUID()}`),
        financialPayload("income", 4_500_000_000_000_000, `b1-race-b2-${crypto.randomUUID()}`),
      ]).select("id"),
    ]);
    for (const batch of transactionBatches) remember(batch, made.aTransactions);
    const transactionAccepted = transactionBatches.filter((item) => item.error === null);
    const transactionRejected = transactionBatches.filter((item) => item.error !== null);
    assert.equal(transactionAccepted.length, 1, "one concurrent multi-row transaction batch must commit");
    assert.equal(transactionRejected.length, 1, "one concurrent multi-row transaction batch must roll back");
    assert.equal(transactionRejected[0].error.code, "22003", "transaction batch loser must report exact aggregate overflow");
    assert.equal(made.aTransactions.length, 2, "all committed transaction rows are recorded for cleanup");
    assertOk(await a.from("transactions").delete().in("id", made.aTransactions), "transaction race cleanup");
    made.aTransactions.length = 0;

    const txUpdateRows = await trackedInsert(a.from("transactions").insert([
      financialPayload("income", 1, `b1-update-a-${crypto.randomUUID()}`),
      financialPayload("income", 1, `b1-update-b-${crypto.randomUUID()}`),
    ]).select("id"), made.aTransactions, "transaction update race fixtures");
    assert.equal(txUpdateRows.length, 2);
    const txUpdates = await Promise.all(txUpdateRows.map((row) =>
      a.from("transactions").update({ amount: 4_503_599_627_370_496 }).eq("id", row.id).select("id").single(),
    ));
    const txUpdateAccepted = txUpdates.filter((item) => item.error === null);
    const txUpdateRejected = txUpdates.filter((item) => item.error !== null);
    assert.equal(txUpdateAccepted.length, 1, "one concurrent transaction update must commit");
    assert.equal(txUpdateRejected.length, 1, "one concurrent transaction update must roll back");
    assert.equal(txUpdateRejected[0].error.code, "22003", "transaction update race loser must report aggregate overflow");
    assertOk(await a.from("transactions").delete().in("id", made.aTransactions), "transaction update race cleanup");
    made.aTransactions.length = 0;

    const aTx = await trackedInsert(
      a.from("transactions").insert(financialPayload("expense", 1200, `b1-a-${crypto.randomUUID()}`)).select("id,user_id").single(),
      made.aTransactions, "A transaction insert",
    );
    const aBudget = await trackedInsert(
      a.from("monthly_budgets").insert({ category: "Makanan", amount: 5000, month: "2026-12" }).select("id,user_id").single(),
      made.aBudgets, "A budget insert",
    );
    const aGoal = await trackedInsert(
      a.from("savings_goals").insert({ name: `B1 A ${crypto.randomUUID()}`, target_amount: 10000, target_date: "2027-01-31" }).select("id,user_id").single(),
      made.aGoals, "A goal insert",
    );
    const bGoal = await trackedInsert(
      b.from("savings_goals").insert({ name: `B1 B ${crypto.randomUUID()}`, target_amount: 10000, target_date: "2027-01-31" }).select("id,user_id").single(),
      made.bGoals, "B goal insert",
    );
    assert.equal(aTx.user_id, userA.user.id);
    assert.equal(aBudget.user_id, userA.user.id);
    assert.equal(aGoal.user_id, userA.user.id);
    assert.equal(bGoal.user_id, userB.user.id);

    // B cannot read, update, or delete A's row in each resource.
    for (const [client, table, id, changes, label] of [
      [b, "transactions", aTx.id, { amount: 1400 }, "transaction"],
      [b, "monthly_budgets", aBudget.id, { amount: 6000 }, "budget"],
      [b, "savings_goals", aGoal.id, { name: "forged" }, "goal"],
    ]) {
      assert.equal(assertOk(await client.from(table).select("id").eq("id", id), `B ${label} read`).length, 0);
      const update = assertOk(await client.from(table).update(changes).eq("id", id).select("id"), `B ${label} update`);
      assert.equal(update.length, 0, `B cannot update A's ${label}`);
      const deletion = assertOk(await client.from(table).delete().eq("id", id).select("id"), `B ${label} delete`);
      assert.equal(deletion.length, 0, `B cannot delete A's ${label}`);
    }

    // Protected columns are not granted even if the row policy would also reject them.
    const forgedInsert = await b.from("transactions").insert({
      ...financialPayload("income", 1, `b1-forged-${crypto.randomUUID()}`),
      id: 8_888_888, user_id: userA.user.id, created_at: new Date().toISOString(),
    }).select("id,user_id");
    remember(forgedInsert, made.aTransactions);
    assert.ok(["428C9", "42501"].includes(forgedInsert.error?.code), "client cannot insert identity or protected owner metadata");
    const protectedUpdate = await a.from("transactions").update({
      id: 8_888_889, user_id: userB.user.id, created_at: new Date().toISOString(),
    }).eq("id", aTx.id).select("id,user_id");
    if (protectedUpdate.error === null) {
      remember(protectedUpdate, made.aTransactions);
      remember(protectedUpdate, made.bTransactions);
    }
    assert.equal(protectedUpdate.error?.code, "42501", "client cannot update id, user_id, or created_at");

    const protectedResources = [
      {
        table: "monthly_budgets", id: aBudget.id,
        insert: { id: 8_888_890, user_id: userA.user.id, created_at: new Date().toISOString(), category: "Tagihan", amount: 1, month: "2026-12" },
        update: { id: 8_888_891, user_id: userB.user.id, created_at: new Date().toISOString() },
        insertRows: made.aBudgets,
        updateRows: [made.aBudgets, made.bBudgets],
      },
      {
        table: "savings_goals", id: aGoal.id,
        insert: { id: 8_888_892, user_id: userA.user.id, created_at: new Date().toISOString(), name: `forged ${crypto.randomUUID()}`, target_amount: 1, target_date: "2027-01-31" },
        update: { id: 8_888_893, user_id: userB.user.id, created_at: new Date().toISOString() },
        insertRows: made.aGoals,
        updateRows: [made.aGoals, made.bGoals],
      },
    ];
    for (const resource of protectedResources) {
      const invalidInsert = await a.from(resource.table).insert(resource.insert).select("id,user_id");
      remember(invalidInsert, resource.insertRows);
      assert.ok(["428C9", "42501"].includes(invalidInsert.error?.code), `${resource.table} insert cannot set id or protected metadata`);
      const invalidUpdate = await a.from(resource.table).update(resource.update).eq("id", resource.id).select("id,user_id");
      if (invalidUpdate.error === null) {
        for (const rows of resource.updateRows) remember(invalidUpdate, rows);
      }
      assert.equal(invalidUpdate.error?.code, "42501", `${resource.table} update cannot set protected columns`);
    }

    const updatedTx = assertOk(await a.from("transactions").update({ amount: 1300 }).eq("id", aTx.id).select("id,amount").single(), "A transaction update");
    assert.equal(updatedTx.amount, 1300);
    const updatedBudget = assertOk(await a.from("monthly_budgets").update({ amount: 6000 }).eq("id", aBudget.id).select("id,amount").single(), "A budget update");
    assert.equal(updatedBudget.amount, 6000);
    const updatedGoal = assertOk(await a.from("savings_goals").update({ name: "B1 A updated" }).eq("id", aGoal.id).select("id,name").single(), "A goal update");
    assert.equal(updatedGoal.name, "B1 A updated");

    const crossGoal = await a.from("savings_contributions").insert({
      goal_id: bGoal.id, amount: 1, date: financialPayload("income", 1, "unused").date,
    }).select("id").single();
    remember(crossGoal, made.aContributions);
    assert.equal(crossGoal.error?.code, "23503", "composite FK rejects contribution to B's goal");

    const contributionUpdateRows = await trackedInsert(a.from("savings_contributions").insert([
      { goal_id: aGoal.id, amount: 1, date: financialPayload("income", 1, "unused").date },
      { goal_id: aGoal.id, amount: 1, date: financialPayload("income", 1, "unused").date },
    ]).select("id"), made.aContributions, "contribution update race fixtures");
    assert.equal(contributionUpdateRows.length, 2);
    const contributionUpdates = await Promise.all(contributionUpdateRows.map((row) =>
      a.from("savings_contributions").update({ amount: 4_503_599_627_370_496 }).eq("id", row.id).select("id").single(),
    ));
    const contributionUpdateAccepted = contributionUpdates.filter((item) => item.error === null);
    const contributionUpdateRejected = contributionUpdates.filter((item) => item.error !== null);
    assert.equal(contributionUpdateAccepted.length, 1, "one concurrent contribution update must commit");
    assert.equal(contributionUpdateRejected.length, 1, "one concurrent contribution update must roll back");
    assert.equal(contributionUpdateRejected[0].error.code, "22003", "contribution update race loser must report aggregate overflow");
    assertOk(await a.from("savings_contributions").delete().in("id", made.aContributions), "contribution update race cleanup");
    made.aContributions.length = 0;

    // Concurrent multi-row contribution batches exercise the per-goal guard.
    const contributionBatches = await Promise.all([
      a.from("savings_contributions").insert([
        { goal_id: aGoal.id, amount: 4_500_000_000_000_000, date: financialPayload("income", 1, "unused").date },
        { goal_id: aGoal.id, amount: 4_500_000_000_000_000, date: financialPayload("income", 1, "unused").date },
      ]).select("id"),
      a.from("savings_contributions").insert([
        { goal_id: aGoal.id, amount: 4_500_000_000_000_000, date: financialPayload("income", 1, "unused").date },
        { goal_id: aGoal.id, amount: 4_500_000_000_000_000, date: financialPayload("income", 1, "unused").date },
      ]).select("id"),
    ]);
    for (const batch of contributionBatches) remember(batch, made.aContributions);
    const contributionAccepted = contributionBatches.filter((item) => item.error === null);
    const contributionRejected = contributionBatches.filter((item) => item.error !== null);
    assert.equal(contributionAccepted.length, 1, "one concurrent multi-row contribution batch must commit");
    assert.equal(contributionRejected.length, 1, "one concurrent multi-row contribution batch must roll back");
    assert.equal(contributionRejected[0].error.code, "22003", "contribution batch loser must report exact overflow");
    assert.equal(made.aContributions.length, 2, "all committed contribution rows are recorded for cleanup");
    assertOk(await a.from("savings_contributions").delete().in("id", made.aContributions), "contribution race cleanup");
    made.aContributions.length = 0;

    const aContribution = await trackedInsert(
      a.from("savings_contributions").insert({ goal_id: aGoal.id, amount: 15000, date: financialPayload("income", 1, "unused").date }).select("id,user_id,goal_id").single(),
      made.aContributions, "A contribution insert",
    );
    assert.equal(aContribution.user_id, userA.user.id);
    const forgedContributionInsert = await a.from("savings_contributions").insert({
      id: 8_888_894, user_id: userA.user.id, created_at: new Date().toISOString(),
      goal_id: aGoal.id, amount: 1, date: financialPayload("income", 1, "unused").date,
    }).select("id,user_id");
    remember(forgedContributionInsert, made.aContributions);
    assert.ok(["428C9", "42501"].includes(forgedContributionInsert.error?.code), "contribution insert cannot set identity or protected metadata");
    const forgedContributionUpdate = await a.from("savings_contributions").update({
      id: 8_888_895, user_id: userB.user.id, created_at: new Date().toISOString(), goal_id: bGoal.id,
    }).eq("id", aContribution.id).select("id,user_id");
    if (forgedContributionUpdate.error === null) {
      remember(forgedContributionUpdate, made.aContributions);
      remember(forgedContributionUpdate, made.bContributions);
    }
    assert.equal(forgedContributionUpdate.error?.code, "42501", "contribution update cannot set protected or goal columns");
    const bContributionRead = assertOk(await b.from("savings_contributions").select("id").eq("id", aContribution.id), "B contribution read");
    assert.equal(bContributionRead.length, 0);
    const bContributionUpdate = assertOk(await b.from("savings_contributions").update({ amount: 2 }).eq("id", aContribution.id).select("id"), "B contribution update");
    assert.equal(bContributionUpdate.length, 0);
    const bContributionDelete = assertOk(await b.from("savings_contributions").delete().eq("id", aContribution.id).select("id"), "B contribution delete");
    assert.equal(bContributionDelete.length, 0);
    const goalMove = await a.from("savings_contributions").update({ goal_id: bGoal.id }).eq("id", aContribution.id).select("id");
    assert.equal(goalMove.error?.code, "42501", "goal_id is insert-only for contributions");
    const updatedContribution = assertOk(await a.from("savings_contributions").update({ amount: 16000 }).eq("id", aContribution.id).select("id,amount").single(), "A contribution update");
    assert.equal(updatedContribution.amount, 16000);
    const contributionDeleted = assertOk(await a.from("savings_contributions").delete().eq("id", aContribution.id).select("id"), "A contribution delete");
    assert.equal(contributionDeleted.length, 1);
    const cascadeContribution = await trackedInsert(
      a.from("savings_contributions").insert({ goal_id: aGoal.id, amount: 10, date: financialPayload("income", 1, "unused").date, note: "cascade QA" }).select("id").single(),
      made.aContributions, "cascade fixture contribution",
    );

    // Direct Data API access is denied for anon on every financial resource.
    const anonCases = [
      ["transactions", { ...financialPayload("income", 1, `b1-anon-${crypto.randomUUID()}`) }],
      ["monthly_budgets", { category: "Operasional", amount: 1, month: "2026-12" }],
      ["savings_goals", { name: "anon goal", target_amount: 1, target_date: "2027-01-01" }],
      ["savings_contributions", { goal_id: aGoal.id, amount: 1, date: financialPayload("income", 1, "unused").date }],
    ];
    for (const [table, body] of anonCases) {
      assert.equal((await anon.from(table).select("id")).error?.code, "42501", `anon cannot select ${table}`);
      const deniedInsert = await anon.from(table).insert(body).select("id");
      assert.equal(deniedInsert.error?.code, "42501", `anon cannot insert ${table}`);
    }

    // Owner CRUD and cascade are exercised after cross-user checks.
    assertOk(await a.from("savings_goals").delete().eq("id", aGoal.id), "A goal delete");
    made.aGoals.length = 0;
    assert.equal(assertOk(await a.from("savings_contributions").select("id").eq("id", cascadeContribution.id), "cascade contribution read").length, 0, "deleting a goal cascades its contributions");
    made.aContributions.length = 0;
    assertOk(await a.from("transactions").delete().eq("id", aTx.id), "A transaction delete");
    made.aTransactions.length = 0;
    assertOk(await a.from("monthly_budgets").delete().eq("id", aBudget.id), "A budget delete");
    made.aBudgets.length = 0;
  } finally {
    if (made.aContributions.length) await a.from("savings_contributions").delete().in("id", made.aContributions);
    if (made.bContributions.length) await b.from("savings_contributions").delete().in("id", made.bContributions);
    if (made.aGoals.length) await a.from("savings_goals").delete().in("id", made.aGoals);
    if (made.bGoals.length) await b.from("savings_goals").delete().in("id", made.bGoals);
    if (made.aTransactions.length) await a.from("transactions").delete().in("id", made.aTransactions);
    if (made.bTransactions.length) await b.from("transactions").delete().in("id", made.bTransactions);
    await a.from("transactions").delete().like("description", "b1-forged-%");
    if (made.aBudgets.length) await a.from("monthly_budgets").delete().in("id", made.aBudgets);
    if (made.bBudgets.length) await b.from("monthly_budgets").delete().in("id", made.bBudgets);
  }
});
