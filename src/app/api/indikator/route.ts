import { NextRequest, NextResponse } from "next/server";
import { databaseError, getServiceClient, readJsonBody, readText, requireRoles } from "@/lib/kpi-server";
import { masterSelect, toIndikator, type IndikatorRow } from "@/lib/kpi-mappers";
import type { IndikatorKpi } from "@/types/kpi";

const tipeOptions: IndikatorKpi["tipe"][] = ["KPI Umum", "KPI Pilar"];
const statusOptions: IndikatorKpi["status"][] = ["Aktif", "Non Aktif"];

export async function POST(request: NextRequest) {
  const auth = await requireRoles(["admin"]);
  if ("error" in auth) return auth.error;

  const body = await readJsonBody(request);
  if (!body) return NextResponse.json({ error: "Data indikator tidak valid." }, { status: 400 });

  const nama = readText(body, "nama", 120);
  const tipe = readText(body, "tipe", 20) as IndikatorKpi["tipe"];
  const status = (readText(body, "status", 20) || "Aktif") as IndikatorKpi["status"];
  const bobot = Number(body.bobot);
  if (!nama) return NextResponse.json({ error: "Nama indikator wajib diisi." }, { status: 400 });
  if (!tipeOptions.includes(tipe)) return NextResponse.json({ error: "Tipe indikator tidak valid." }, { status: 400 });
  if (!statusOptions.includes(status)) return NextResponse.json({ error: "Status indikator tidak valid." }, { status: 400 });
  if (!Number.isFinite(bobot) || bobot < 0 || bobot > 100) {
    return NextResponse.json({ error: "Bobot harus antara 0 sampai 100." }, { status: 400 });
  }

  const service = getServiceClient();
  if ("error" in service) return service.error;

  const { data: existing, error: sumError } = await service.client.from("indikator_kpi").select("bobot");
  if (sumError) return databaseError(sumError);
  const totalBobot = (existing ?? []).reduce((sum, row) => sum + Number(row.bobot), 0);
  if (totalBobot + bobot > 100) {
    return NextResponse.json(
      { error: `Total bobot tidak boleh melebihi 100%. Sisa kuota bobot: ${100 - totalBobot}%.` },
      { status: 400 },
    );
  }

  const { data, error } = await service.client
    .from("indikator_kpi")
    .insert({
      id: `ind-${Date.now()}`,
      nama,
      tipe,
      bobot,
      target_kinerja: readText(body, "targetKinerja", 1000),
      status,
    })
    .select(masterSelect.indikator)
    .single();
  if (error) return databaseError(error);

  return NextResponse.json({ indikator: toIndikator(data as IndikatorRow) }, { status: 201 });
}
