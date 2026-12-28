"use server";

import { resolveFinancialBackend } from "@/lib/supabase/financial-request";

type NameResult = { ok: true; name: string; message: string } | { ok: false; message: string };

export async function updateDisplayName(form: FormData): Promise<NameResult> {
  const raw = form.get("name");
  const name = typeof raw === "string" ? raw.trim().replace(/\s+/g, " ") : "";
  if (!name || name.length > 80 || /[\u0000-\u001f\u007f-\u009f]/.test(name)) {
    return { ok: false, message: "Nama harus berisi 1 sampai 80 karakter yang valid." };
  }
  const backend = await resolveFinancialBackend();
  if (backend.kind !== "supabase") return { ok: false, message: "Masuk ke akun privat terlebih dahulu." };
  try {
    const { data, error } = await backend.session.client.auth.updateUser({ data: { pundira_display_name: name } });
    if (error || data.user?.id !== backend.session.userId || data.user.user_metadata?.pundira_display_name !== name) {
      return { ok: false, message: "Nama belum dapat diperbarui. Coba lagi." };
    }
    return { ok: true, name, message: "Nama berhasil diperbarui." };
  } catch { return { ok: false, message: "Nama belum dapat diperbarui. Coba lagi." }; }
}
