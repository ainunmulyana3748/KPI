import { NextRequest, NextResponse } from "next/server";
import {
  createServiceClient,
  parsePeriodeBody,
  periodeSelectColumns,
  requireAdminSession,
  serviceUnavailableResponse,
  toPeriode,
  toPeriodeUpdate,
  type PeriodeRow,
} from "@/lib/periode-server";

type RouteContext = { params: Promise<{ id: string }> };

export async function PUT(request: NextRequest, { params }: RouteContext) {
  const session = await requireAdminSession();
  if ("error" in session) return session.error;

  const { id } = await params;
  if (!id || id.length > 64) {
    return NextResponse.json({ error: "ID periode tidak valid." }, { status: 400 });
  }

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
  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: "Tidak ada data periode yang diubah." }, { status: 400 });
  }

  const admin = createServiceClient();
  if (!admin) return serviceUnavailableResponse();

  const { data: existingRow, error: findError } = await admin
    .from("periode_penilaian")
    .select(periodeSelectColumns)
    .eq("id", id)
    .maybeSingle();
  if (findError) {
    return NextResponse.json({ error: "Periode tidak dapat dimuat." }, { status: 500 });
  }
  if (!existingRow) {
    return NextResponse.json({ error: "Periode tidak ditemukan." }, { status: 404 });
  }

  const existing = toPeriode(existingRow as PeriodeRow);
  if (existing.status === "Complete" && Object.keys(data).some((key) => key !== "status")) {
    return NextResponse.json(
      { error: "Periode yang sudah Complete hanya dapat diubah statusnya." },
      { status: 400 },
    );
  }

  const startDate = data.startDate ?? existing.startDate;
  const endDate = data.endDate ?? existing.endDate;
  if (endDate <= startDate) {
    return NextResponse.json(
      { error: "Tanggal akhir pengisian harus lebih besar dari tanggal mulai pengisian." },
      { status: 400 },
    );
  }

  const { data: updatedRow, error: updateError } = await admin
    .from("periode_penilaian")
    .update(toPeriodeUpdate(data))
    .eq("id", id)
    .select(periodeSelectColumns)
    .single();
  if (updateError || !updatedRow) {
    return NextResponse.json(
      { error: "Perubahan periode tidak dapat disimpan: " + (updateError?.message ?? "data kosong") },
      { status: 500 },
    );
  }

  return NextResponse.json({ periode: toPeriode(updatedRow as PeriodeRow) });
}

export async function DELETE(_request: NextRequest, { params }: RouteContext) {
  const session = await requireAdminSession();
  if ("error" in session) return session.error;

  const { id } = await params;
  if (!id || id.length > 64) {
    return NextResponse.json({ error: "ID periode tidak valid." }, { status: 400 });
  }

  const admin = createServiceClient();
  if (!admin) return serviceUnavailableResponse();

  const { data: existingRow, error: findError } = await admin
    .from("periode_penilaian")
    .select("status")
    .eq("id", id)
    .maybeSingle();
  if (findError) {
    return NextResponse.json({ error: "Periode tidak dapat dimuat." }, { status: 500 });
  }
  if (!existingRow) {
    return NextResponse.json({ error: "Periode tidak ditemukan." }, { status: 404 });
  }
  if (existingRow.status === "Complete") {
    return NextResponse.json(
      { error: "Periode yang sudah Complete tidak dapat dihapus." },
      { status: 400 },
    );
  }

  const { error: deleteError } = await admin.from("periode_penilaian").delete().eq("id", id);
  if (deleteError) {
    return NextResponse.json(
      { error: "Periode tidak dapat dihapus: " + deleteError.message },
      { status: 500 },
    );
  }

  return NextResponse.json({ success: true });
}
