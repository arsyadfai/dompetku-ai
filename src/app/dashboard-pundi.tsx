"use client";

import { useId } from "react";
import { Pundi } from "./auth/pundi";

type Mood = "wave" | "question" | "danger" | "success";
export function DashboardPundi({ mood, className = "" }: { mood: Mood; className?: string }) {
  const id = "dashboard-pundi-" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  return <span className={`dashboard-pundi ${className}`} data-mood={mood} aria-hidden="true">
    <Pundi id={id} dashboardMood={mood}/>
    {(mood==="question"||mood==="danger")&&<span className="pundi-mood-badge">{mood==="question"?"?":"!"}</span>}
  </span>;
}
