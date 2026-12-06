import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  createServiceClient,
  getToday,
  parsePeriodeBody,
  periodeSelectColumns,
  requireAdminSession,
  serviceUnavailableResponse,
  toPeriode,
  type PeriodeRow,
} from "@/lib/periode-server";

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Sesi login diperlukan." }, { status: 401 });
  }

  const { data, error } = await supabase
    .from("periode_penilaian")
    .select(periodeSelectColumns)
    .order("created_at", { ascending: false });
  if (error) {
    return NextResponse.json({ error: "Data periode tidak dapat dimuat." }, { status: 500 });
  }

  return NextResponse.json({ periode: (data as PeriodeRow[]).map(toPeriode) });
}

export async function POST(request: NextRequest) {
  const session = await requireAdminSession();
  if ("error" in session) return session.error;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Data periode tidak valid." }, { status: 400 });
  }

  const parsed = parsePeriodeBody(body);
  if ("error" in parsed) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }
  const { data } = parsed;
  if (
    !data.namaPeriode ||
    !data.quartal ||
    !data.quartalLabel ||
    data.tahun === undefined ||
    !data.startDate ||
    !data.endDate
  ) {
    return NextResponse.json({ error: "Lengkapi semua data periode." }, { status: 400 });
  }

  const today = getToday();
  if (data.startDate < today) {
    return NextResponse.json(
      { error: "Tanggal mulai pengisian hanya bisa diisi dengan tanggal hari ini atau masa depan." },
      { status: 400 },
    );
  }
  if (data.endDate <= data.startDate) {
    return NextResponse.json(
      { error: "Tanggal akhir pengisian harus lebih besar dari tanggal mulai pengisian." },
      { status: 400 },
    );
  }

  const admin = createServiceClient();
  if (!admin) return serviceUnavailableResponse();

  const { data: row, error } = await admin
    .from("periode_penilaian")
    .insert({
      id: `per-${Date.now()}`,
      nama_periode: data.namaPeriode,
      quartal: data.quartal,
      quartal_label: data.quartalLabel,
      tahun: data.tahun,
      start_date: data.startDate,
      end_date: data.endDate,
      status: data.status ?? "Waiting",
    })
    .select(periodeSelectColumns)
    .single();
  if (error || !row) {
    return NextResponse.json(
      { error: "Periode tidak dapat disimpan: " + (error?.message ?? "data kosong") },
      { status: 500 },
    );
  }

  return NextResponse.json({ periode: toPeriode(row as PeriodeRow) }, { status: 201 });
}
