import type { NextRequest } from "next/server";
import { startGoogleOAuth } from "@/lib/supabase/google-oauth";

export function POST(request: NextRequest) {
  return startGoogleOAuth(request);
}
