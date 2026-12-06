import { NextRequest, NextResponse } from "next/server";
import { databaseError, getServiceClient, readJsonBody, readText, requireRoles } from "@/lib/kpi-server";
import { masterSelect, toDivisi, type DivisiRow } from "@/lib/kpi-mappers";

export async function POST(request: NextRequest) {
  const auth = await requireRoles(["admin"]);
  if ("error" in auth) return auth.error;

  const body = await readJsonBody(request);
  if (!body) return NextResponse.json({ error: "Data divisi tidak valid." }, { status: 400 });

  const nama = readText(body, "nama", 120);
  if (!nama) return NextResponse.json({ error: "Nama divisi wajib diisi (maksimal 120 karakter)." }, { status: 400 });

  const service = getServiceClient();
  if ("error" in service) return service.error;

  const { data, error } = await service.client
    .from("divisi")
    .insert({
      id: `div-${Date.now()}`,
      nama,
      deskripsi: readText(body, "deskripsi", 500),
      created_at: new Date().toISOString().split("T")[0],
    })
    .select(masterSelect.divisi)
    .single();
  if (error) return databaseError(error);

  return NextResponse.json({ divisi: toDivisi(data as DivisiRow) }, { status: 201 });
}
