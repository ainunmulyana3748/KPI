import { NextRequest, NextResponse } from "next/server";
import { createClient as createSupabaseAdmin, type SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import type { Role } from "@/types/kpi";

export type Requester = { userId: string; role: Role; karyawanId: string | null };

export async function requireRoles(
  allowed: Role[],
): Promise<{ requester: Requester } | { error: NextResponse }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: NextResponse.json({ error: "Sesi login diperlukan." }, { status: 401 }) };
  }

  const { data: account } = await supabase
    .from("user_accounts")
    .select("role, karyawan_id")
    .eq("id", user.id)
    .maybeSingle();
  const role = account?.role as Role | undefined;
  if (!role || !allowed.includes(role)) {
    return {
      error: NextResponse.json(
        { error: "Anda tidak memiliki akses untuk tindakan ini." },
        { status: 403 },
      ),
    };
  }

  return {
    requester: { userId: user.id, role, karyawanId: account?.karyawan_id ?? null },
  };
}

export function getServiceClient(): { client: SupabaseClient } | { error: NextResponse } {
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!serviceRoleKey || !supabaseUrl) {
    return {
      error: NextResponse.json(
        { error: "Layanan data belum dikonfigurasi. Pastikan SUPABASE_SERVICE_ROLE_KEY tersedia." },
        { status: 503 },
      ),
    };
  }

  return {
    client: createSupabaseAdmin(supabaseUrl.replace(/\/rest\/v1\/?$/, ""), serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    }),
  };
}

export async function readJsonBody(request: NextRequest): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await request.json();
    return body && typeof body === "object" ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

// Returns the trimmed string, or "" when the value is missing, not a string, or longer than maxLength.
export function readText(body: Record<string, unknown>, key: string, maxLength: number): string {
  const value = body[key];
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  return trimmed.length <= maxLength ? trimmed : "";
}

export function databaseError(error: { code?: string; message: string }) {
  if (error.code === "23503") {
    return NextResponse.json(
      { error: "Data tidak dapat diubah atau dihapus karena masih dipakai data lain." },
      { status: 409 },
    );
  }
  if (error.code === "23505") {
    return NextResponse.json(
      { error: "Data dengan NIK atau ID yang sama sudah ada." },
      { status: 409 },
    );
  }
  return NextResponse.json(
    { error: "Gagal menyimpan ke database: " + error.message },
    { status: 500 },
  );
}
