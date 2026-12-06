import { NextRequest, NextResponse } from "next/server";
import { databaseError, getServiceClient, readJsonBody, readText, requireRoles } from "@/lib/kpi-server";
import { masterSelect, toJabatan, type JabatanRow } from "@/lib/kpi-mappers";

type RouteContext = { params: Promise<{ id: string }> };

export async function PUT(request: NextRequest, { params }: RouteContext) {
  const auth = await requireRoles(["admin"]);
  if ("error" in auth) return auth.error;

  const { id } = await params;
  const body = await readJsonBody(request);
  if (!body) return NextResponse.json({ error: "Data jabatan tidak valid." }, { status: 400 });

  const update: Record<string, string> = {};
  if ("nama" in body) {
    const nama = readText(body, "nama", 120);
    if (!nama) return NextResponse.json({ error: "Nama jabatan wajib diisi (maksimal 120 karakter)." }, { status: 400 });
    update.nama = nama;
  }
  if ("deskripsi" in body) update.deskripsi = readText(body, "deskripsi", 500);

  const service = getServiceClient();
  if ("error" in service) return service.error;

  if ("divisiId" in body) {
    const divisiId = readText(body, "divisiId", 64);
    const { data: divisi } = await service.client
      .from("divisi")
      .select("nama")
      .eq("id", divisiId)
      .maybeSingle();
    if (!divisi) return NextResponse.json({ error: "Divisi tidak ditemukan." }, { status: 400 });
    update.divisi_id = divisiId;
    update.divisi_nama = divisi.nama;
  }

  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: "Tidak ada perubahan yang dikirim." }, { status: 400 });
  }

  const { data, error } = await service.client
    .from("jabatan")
    .update(update)
    .eq("id", id)
    .select(masterSelect.jabatan)
    .maybeSingle();
  if (error) return databaseError(error);
  if (!data) return NextResponse.json({ error: "Jabatan tidak ditemukan." }, { status: 404 });

  if (update.nama) {
    const { error: karyawanError } = await service.client
      .from("karyawan")
      .update({ jabatan_nama: update.nama })
      .eq("jabatan_id", id);
    if (karyawanError) return databaseError(karyawanError);
  }

  return NextResponse.json({ jabatan: toJabatan(data as JabatanRow) });
}

export async function DELETE(_request: NextRequest, { params }: RouteContext) {
  const auth = await requireRoles(["admin"]);
  if ("error" in auth) return auth.error;

  const { id } = await params;
  const service = getServiceClient();
  if ("error" in service) return service.error;

  const { error } = await service.client.from("jabatan").delete().eq("id", id);
  if (error) return databaseError(error);

  return NextResponse.json({ success: true });
}
