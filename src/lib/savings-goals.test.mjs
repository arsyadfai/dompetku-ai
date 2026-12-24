import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { getSavingsGoalStatus, listSavingsGoalSummaries, SubmissionLock, updateSavingsContribution } from "./savings-goals.ts";

function createDatabase() {
  const database = new DatabaseSync(":memory:");
  database.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE savings_goals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      target_amount INTEGER NOT NULL CHECK(target_amount > 0),
      target_date TEXT NOT NULL
    );
    CREATE TABLE savings_contributions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      goal_id INTEGER NOT NULL REFERENCES savings_goals(id) ON DELETE CASCADE,
      amount INTEGER NOT NULL CHECK(amount > 0),
      date TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT ''
    );
  `);
  return database;
}

function addGoal(database, name, targetAmount, targetDate) {
  return Number(database.prepare("INSERT INTO savings_goals(name,target_amount,target_date) VALUES(?,?,?)")
    .run(name, targetAmount, targetDate).lastInsertRowid);
}

function addContribution(database, goalId, amount, date) {
  return Number(database.prepare("INSERT INTO savings_contributions(goal_id,amount,date) VALUES(?,?,?)")
    .run(goalId, amount, date).lastInsertRowid);
}

test("goal is running before its deadline", () => {
  assert.equal(getSavingsGoalStatus({ saved: 400, targetAmount: 1_000, targetDate: "2026-12-25" }, "2026-12-24"), "running");
});

test("unreached goal is late after its deadline", () => {
  assert.equal(getSavingsGoalStatus({ saved: 400, targetAmount: 1_000, targetDate: "2026-12-23" }, "2026-12-24"), "late");
});

test("goal reached at exactly one hundred percent is achieved", () => {
  assert.equal(getSavingsGoalStatus({ saved: 1_000, targetAmount: 1_000, targetDate: "2026-12-24" }, "2026-12-24"), "achieved");
});

test("achieved goal remains achieved after its deadline", () => {
  assert.equal(getSavingsGoalStatus({ saved: 1_000, targetAmount: 1_000, targetDate: "2026-12-23" }, "2026-12-24"), "achieved");
});

test("contributions after target date are included in saved progress", () => {
  const database = createDatabase();
  try {
    const goalId = addGoal(database, "Dana darurat", 1_000, "2026-12-10");
    addContribution(database, goalId, 700, "2026-12-11");
    assert.equal(listSavingsGoalSummaries(database, "2026-12-12")[0].saved, 700);
  } finally {
    database.close();
  }
});

test("overfunding preserves actual saved amount and reports excess", () => {
  const database = createDatabase();
  try {
    const goalId = addGoal(database, "Dana darurat", 1_000, "2026-12-30");
    addContribution(database, goalId, 1_250, "2026-12-20");
    assert.deepEqual(listSavingsGoalSummaries(database, "2026-12-24")[0], {
      id: goalId,
      name: "Dana darurat",
      targetAmount: 1_000,
      targetDate: "2026-12-30",
      saved: 1_250,
      progressPercent: "125%",
      status: "achieved",
      overTarget: 250,
    });
  } finally {
    database.close();
  }
});

test("contribution aggregate accepts the safe boundary and rejects an unsafe total", async () => {
  const { assertContributionTotalIsSafe, FinancialPrecisionError } = await import("./financial-precision.ts");
  const database = createDatabase();
  try {
    const goalId = addGoal(database, "Dana", Number.MAX_SAFE_INTEGER, "2026-12-30");
    addContribution(database, goalId, Number.MAX_SAFE_INTEGER - 1, "2026-12-20");
    assert.doesNotThrow(() => assertContributionTotalIsSafe(database, goalId, 1));
    assert.throws(() => assertContributionTotalIsSafe(database, goalId, 2), FinancialPrecisionError);
  } finally {
    database.close();
  }
});

test("editing a contribution updates the goal progress", () => {
  const database = createDatabase();
  try {
    const goalId = addGoal(database, "Dana darurat", 1_000, "2026-12-30");
    const contributionId = addContribution(database, goalId, 300, "2026-12-20");
    assert.equal(updateSavingsContribution(database, {
      id: contributionId,
      goalId,
      amount: 750,
      date: "2026-12-20",
      note: "Diperbarui",
    }), true);
    assert.equal(listSavingsGoalSummaries(database, "2026-12-24")[0].saved, 750);
    assert.equal(updateSavingsContribution(database, {
      id: contributionId,
      goalId: goalId + 1,
      amount: 900,
      date: "2026-12-20",
      note: "Target lain",
    }), false);
  } finally {
    database.close();
  }
});

test("deleting a contribution updates the goal progress", () => {
  const database = createDatabase();
  try {
    const goalId = addGoal(database, "Dana darurat", 1_000, "2026-12-30");
    const contributionId = addContribution(database, goalId, 300, "2026-12-20");
    addContribution(database, goalId, 200, "2026-12-21");
    database.prepare("DELETE FROM savings_contributions WHERE id=?").run(contributionId);
    assert.equal(listSavingsGoalSummaries(database, "2026-12-24")[0].saved, 200);
  } finally {
    database.close();
  }
});

test("two goals keep their contributions isolated", () => {
  const database = createDatabase();
  try {
    const first = addGoal(database, "Dana darurat", 1_000, "2026-12-30");
    const second = addGoal(database, "Liburan", 2_000, "2027-06-30");
    addContribution(database, first, 300, "2026-12-20");
    addContribution(database, second, 900, "2026-12-21");
    assert.deepEqual(listSavingsGoalSummaries(database, "2026-12-24").map((goal) => goal.saved), [300, 900]);
  } finally {
    database.close();
  }
});

test("deleting a goal cascades to its contributions", () => {
  const database = createDatabase();
  try {
    const goalId = addGoal(database, "Dana darurat", 1_000, "2026-12-30");
    addContribution(database, goalId, 300, "2026-12-20");
    database.prepare("DELETE FROM savings_goals WHERE id=?").run(goalId);
    assert.equal(database.prepare("SELECT COUNT(*) AS count FROM savings_contributions WHERE goal_id=?").get(goalId).count, 0);
  } finally {
    database.close();
  }
});

test("submission lock rejects a second concurrent contribution submit and releases after completion", async () => {
  const lock = new SubmissionLock();
  let requestCount = 0;
  let finishFirst;
  const first = (async () => {
    if (!lock.acquire()) return false;
    requestCount += 1;
    try {
      await new Promise((resolve) => { finishFirst = resolve; });
      return true;
    } finally {
      lock.release();
    }
  })();

  assert.equal(lock.acquire(), false);
  finishFirst();
  assert.equal(await first, true);
  assert.equal(requestCount, 1);
  assert.equal(lock.acquire(), true);
  lock.release();
});
