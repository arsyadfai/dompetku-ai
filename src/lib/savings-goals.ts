import type { DatabaseSync } from "node:sqlite";
import { sumContributionAmounts, toSafeRupiahNumber } from "./financial-precision.ts";

export type SavingsGoalStatus = "running" | "late" | "achieved";

export type SavingsGoalSummary = {
  id: number;
  name: string;
  targetAmount: number;
  targetDate: string;
  saved: number;
  progressPercent: string;
  status: SavingsGoalStatus;
  overTarget: number;
};

type GoalAmounts = Pick<SavingsGoalSummary, "saved" | "targetAmount" | "targetDate">;

export function getSavingsGoalStatus(goal: GoalAmounts, today: string): SavingsGoalStatus {
  if (goal.saved >= goal.targetAmount) return "achieved";
  if (today > goal.targetDate) return "late";
  return "running";
}

export function formatGoalProgressPercent(saved: number, targetAmount: number): string {
  const scaledPercent = (BigInt(saved) * BigInt(10_000) + BigInt(targetAmount) / BigInt(2)) / BigInt(targetAmount);
  const whole = scaledPercent / BigInt(100);
  const fraction = String(scaledPercent % BigInt(100)).padStart(2, "0").replace(/0+$/, "");
  return `${whole}${fraction ? `,${fraction}` : ""}%`;
}

export function listSavingsGoalSummaries(database: Pick<DatabaseSync, "prepare">, today: string): SavingsGoalSummary[] {
  const rows = database.prepare("SELECT id,name,CAST(target_amount AS TEXT) AS targetAmount,target_date AS targetDate FROM savings_goals ORDER BY target_date,id")
    .all() as Array<{ id: number; name: string; targetAmount: string; targetDate: string }>;
  const contributionRows = database.prepare("SELECT goal_id AS goalId,CAST(amount AS TEXT) AS amount FROM savings_contributions")
    .all() as Array<{ goalId: number; amount: string }>;
  const contributionsByGoal = new Map<number, bigint>();
  for (const contribution of contributionRows) {
    const total = (contributionsByGoal.get(contribution.goalId) ?? BigInt(0)) + BigInt(contribution.amount);
    toSafeRupiahNumber(total, "Total kontribusi target");
    contributionsByGoal.set(contribution.goalId, total);
  }

  return rows.map((goal) => {
    const saved = toSafeRupiahNumber(contributionsByGoal.get(goal.id) ?? BigInt(0), "Total kontribusi target");
    const targetAmount = toSafeRupiahNumber(BigInt(goal.targetAmount), "Nominal target");
    const progress = { ...goal, saved, targetAmount };
    return {
      ...progress,
      progressPercent: formatGoalProgressPercent(saved, progress.targetAmount),
      status: getSavingsGoalStatus({ ...progress, targetDate: goal.targetDate }, today),
      overTarget: Math.max(0, saved - progress.targetAmount),
    };
  });
}

export function updateSavingsContribution(
  database: Pick<DatabaseSync, "prepare">,
  input: { id: number; goalId: number; amount: number; date: string; note: string },
) {
  const existing = database.prepare("SELECT goal_id AS goalId FROM savings_contributions WHERE id=?").get(input.id) as { goalId: number } | undefined;
  if (!existing || existing.goalId !== input.goalId) return false;
  const goal = database.prepare("SELECT id FROM savings_goals WHERE id=?").get(input.goalId);
  if (!goal) return false;
  return database.prepare("UPDATE savings_contributions SET amount=?,date=?,note=? WHERE id=? AND goal_id=?")
    .run(input.amount, input.date, input.note, input.id, input.goalId).changes > 0;
}

export { sumContributionAmounts };

export class SubmissionLock {
  #locked = false;

  acquire() {
    if (this.#locked) return false;
    this.#locked = true;
    return true;
  }

  release() {
    this.#locked = false;
  }
}
