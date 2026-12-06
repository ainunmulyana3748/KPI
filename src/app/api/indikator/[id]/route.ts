import { NextRequest, NextResponse } from "next/server";
import { databaseError, getServiceClient, readJsonBody, readText, requireRoles } from "@/lib/kpi-server";
import { masterSelect, toIndikator, type IndikatorRow } from "@/lib/kpi-mappers";
import type { IndikatorKpi } from "@/types/kpi";

type RouteContext = { params: Promise<{ id: string }> };

const tipeOptions: IndikatorKpi["tipe"][] = ["KPI Umum", "KPI Pilar"];
const statusOptions: IndikatorKpi["status"][] = ["Aktif", "Non Aktif"];

export async function PUT(request: NextRequest, { params }: RouteContext) {
  const auth = await requireRoles(["admin"]);
  if ("error" in auth) return auth.error;

  const { id } = await params;
  const body = await readJsonBody(request);
  if (!body) return NextResponse.json({ error: "Data indikator tidak valid." }, { status: 400 });

  const update: Record<string, string | number> = {};
  if ("nama" in body) {
    const nama = readText(body, "nama", 120);
    if (!nama) return NextResponse.json({ error: "Nama indikator wajib diisi." }, { status: 400 });
    update.nama = nama;
  }
  if ("tipe" in body) {
    const tipe = readText(body, "tipe", 20) as IndikatorKpi["tipe"];
    if (!tipeOptions.includes(tipe)) return NextResponse.json({ error: "Tipe indikator tidak valid." }, { status: 400 });
    update.tipe = tipe;
  }
  if ("status" in body) {
    const status = readText(body, "status", 20) as IndikatorKpi["status"];
    if (!statusOptions.includes(status)) return NextResponse.json({ error: "Status indikator tidak valid." }, { status: 400 });
    update.status = status;
  }
  if ("targetKinerja" in body) update.target_kinerja = readText(body, "targetKinerja", 1000);

  const service = getServiceClient();
  if ("error" in service) return service.error;

  if ("bobot" in body) {
    const bobot = Number(body.bobot);
    if (!Number.isFinite(bobot) || bobot < 0 || bobot > 100) {
      return NextResponse.json({ error: "Bobot harus antara 0 sampai 100." }, { status: 400 });
    }
    const { data: others, error: sumError } = await service.client
      .from("indikator_kpi")
      .select("bobot")
      .neq("id", id);
    if (sumError) return databaseError(sumError);
    const otherTotal = (others ?? []).reduce((sum, row) => sum + Number(row.bobot), 0);
    if (otherTotal + bobot > 100) {
      return NextResponse.json(
        { error: `Total bobot tidak boleh melebihi 100%. Maksimal untuk indikator ini: ${100 - otherTotal}%.` },
        { status: 400 },
      );
    }
    update.bobot = bobot;
  }

  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: "Tidak ada perubahan yang dikirim." }, { status: 400 });
  }

  const { data, error } = await service.client
    .from("indikator_kpi")
    .update(update)
    .eq("id", id)
    .select(masterSelect.indikator)
    .maybeSingle();
  if (error) return databaseError(error);
  if (!data) return NextResponse.json({ error: "Indikator tidak ditemukan." }, { status: 404 });

  return NextResponse.json({ indikator: toIndikator(data as IndikatorRow) });
}

export async function DELETE(_request: NextRequest, { params }: RouteContext) {
  const auth = await requireRoles(["admin"]);
  if ("error" in auth) return auth.error;

  const { id } = await params;
  const service = getServiceClient();
  if ("error" in service) return service.error;

  const { error } = await service.client.from("indikator_kpi").delete().eq("id", id);
  if (error) return databaseError(error);

  return NextResponse.json({ success: true });
}
