import { NextResponse } from "next/server";
import { createClient as createSupabaseAdmin } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import type { PeriodePenilaian, PeriodeStatus, QuartalType } from "@/types/kpi";

export const periodeSelectColumns =
  "id, nama_periode, quartal, quartal_label, tahun, start_date, end_date, status";

const periodeStatuses: PeriodeStatus[] = ["Waiting", "Aktif", "Complete"];
const quartalTypes: QuartalType[] = ["Q1", "Q2", "Q3", "Q4"];

export type PeriodeRow = {
  id: string;
  nama_periode: string;
  quartal: QuartalType;
  quartal_label: string;
  tahun: number;
  start_date: string;
  end_date: string;
  status: PeriodeStatus;
};

export type PeriodeInput = Partial<Omit<PeriodePenilaian, "id">>;

export function toPeriode(row: PeriodeRow): PeriodePenilaian {
  return {
    id: row.id,
    namaPeriode: row.nama_periode,
    quartal: row.quartal,
    quartalLabel: row.quartal_label,
    tahun: row.tahun,
    startDate: row.start_date,
    endDate: row.end_date,
    status: row.status,
  };
}

export function getToday() {
  return new Date().toISOString().split("T")[0];
}

function isIsoDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
}

export function parsePeriodeBody(
  body: Record<string, unknown>,
): { data: PeriodeInput } | { error: string } {
  const data: PeriodeInput = {};

  if ("namaPeriode" in body) {
    const name = typeof body.namaPeriode === "string" ? body.namaPeriode.trim() : "";
    if (!name || name.length > 120) return { error: "Nama periode wajib diisi (maksimal 120 karakter)." };
    data.namaPeriode = name;
  }
  if ("quartal" in body) {
    if (!quartalTypes.includes(body.quartal as QuartalType)) return { error: "Kuartal tidak valid." };
    data.quartal = body.quartal as QuartalType;
  }
  if ("quartalLabel" in body) {
    const label = typeof body.quartalLabel === "string" ? body.quartalLabel.trim() : "";
    if (!label || label.length > 80) return { error: "Label kuartal tidak valid." };
    data.quartalLabel = label;
  }
  if ("tahun" in body) {
    const year = body.tahun;
    if (typeof year !== "number" || !Number.isInteger(year) || year < 2000 || year > 2100) {
      return { error: "Tahun tidak valid." };
    }
    data.tahun = year;
  }
  if ("startDate" in body) {
    if (typeof body.startDate !== "string" || !isIsoDate(body.startDate)) {
      return { error: "Tanggal mulai tidak valid." };
    }
    data.startDate = body.startDate;
  }
  if ("endDate" in body) {
    if (typeof body.endDate !== "string" || !isIsoDate(body.endDate)) {
      return { error: "Tanggal akhir tidak valid." };
    }
    data.endDate = body.endDate;
  }
  if ("status" in body) {
    if (!periodeStatuses.includes(body.status as PeriodeStatus)) return { error: "Status periode tidak valid." };
    data.status = body.status as PeriodeStatus;
  }

  return { data };
}

export function toPeriodeUpdate(data: PeriodeInput) {
  const update: Partial<Omit<PeriodeRow, "id">> = {};
  if (data.namaPeriode !== undefined) update.nama_periode = data.namaPeriode;
  if (data.quartal !== undefined) update.quartal = data.quartal;
  if (data.quartalLabel !== undefined) update.quartal_label = data.quartalLabel;
  if (data.tahun !== undefined) update.tahun = data.tahun;
  if (data.startDate !== undefined) update.start_date = data.startDate;
  if (data.endDate !== undefined) update.end_date = data.endDate;
  if (data.status !== undefined) update.status = data.status;
  return update;
}

export async function requireAdminSession() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: NextResponse.json({ error: "Sesi login diperlukan." }, { status: 401 }) };
  }

  const { data: requester } = await supabase
    .from("user_accounts")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  if (requester?.role !== "admin") {
    return {
      error: NextResponse.json(
        { error: "Hanya HRD yang dapat mengelola periode penilaian." },
        { status: 403 },
      ),
    };
  }

  return { userId: user.id };
}

export function createServiceClient() {
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!serviceRoleKey || !supabaseUrl) return null;

  return createSupabaseAdmin(supabaseUrl.replace(/\/rest\/v1\/?$/, ""), serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export const serviceUnavailableResponse = () =>
  NextResponse.json(
    { error: "Layanan periode belum dikonfigurasi. Pastikan SUPABASE_SERVICE_ROLE_KEY tersedia." },
    { status: 503 },
  );
