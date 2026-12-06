import { NextRequest, NextResponse } from "next/server";
import { databaseError, getServiceClient, readJsonBody, readText, requireRoles } from "@/lib/kpi-server";
import { masterSelect, toJabatan, type JabatanRow } from "@/lib/kpi-mappers";

export async function POST(request: NextRequest) {
  const auth = await requireRoles(["admin"]);
  if ("error" in auth) return auth.error;

  const body = await readJsonBody(request);
  if (!body) return NextResponse.json({ error: "Data jabatan tidak valid." }, { status: 400 });

  const nama = readText(body, "nama", 120);
  const divisiId = readText(body, "divisiId", 64);
  if (!nama || !divisiId) {
    return NextResponse.json({ error: "Nama jabatan dan divisi wajib diisi." }, { status: 400 });
  }

  const service = getServiceClient();
  if ("error" in service) return service.error;

  const { data: divisi } = await service.client
    .from("divisi")
    .select("nama")
    .eq("id", divisiId)
    .maybeSingle();
  if (!divisi) return NextResponse.json({ error: "Divisi tidak ditemukan." }, { status: 400 });

  const { data, error } = await service.client
    .from("jabatan")
    .insert({
      id: `jab-${Date.now()}`,
      nama,
      divisi_id: divisiId,
      divisi_nama: divisi.nama,
      deskripsi: readText(body, "deskripsi", 500),
    })
    .select(masterSelect.jabatan)
    .single();
  if (error) return databaseError(error);

  return NextResponse.json({ jabatan: toJabatan(data as JabatanRow) }, { status: 201 });
}
