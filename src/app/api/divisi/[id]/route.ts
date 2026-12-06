import { NextRequest, NextResponse } from "next/server";
import { databaseError, getServiceClient, readJsonBody, readText, requireRoles } from "@/lib/kpi-server";
import { masterSelect, toDivisi, type DivisiRow } from "@/lib/kpi-mappers";

type RouteContext = { params: Promise<{ id: string }> };

export async function PUT(request: NextRequest, { params }: RouteContext) {
  const auth = await requireRoles(["admin"]);
  if ("error" in auth) return auth.error;

  const { id } = await params;
  const body = await readJsonBody(request);
  if (!body) return NextResponse.json({ error: "Data divisi tidak valid." }, { status: 400 });

  const update: { nama?: string; deskripsi?: string } = {};
  if ("nama" in body) {
    const nama = readText(body, "nama", 120);
    if (!nama) return NextResponse.json({ error: "Nama divisi wajib diisi (maksimal 120 karakter)." }, { status: 400 });
    update.nama = nama;
  }
  if ("deskripsi" in body) update.deskripsi = readText(body, "deskripsi", 500);
  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: "Tidak ada perubahan yang dikirim." }, { status: 400 });
  }

  const service = getServiceClient();
  if ("error" in service) return service.error;

  const { data, error } = await service.client
    .from("divisi")
    .update(update)
    .eq("id", id)
    .select(masterSelect.divisi)
    .maybeSingle();
  if (error) return databaseError(error);
  if (!data) return NextResponse.json({ error: "Divisi tidak ditemukan." }, { status: 404 });

  if (update.nama) {
    const { error: jabatanError } = await service.client
      .from("jabatan")
      .update({ divisi_nama: update.nama })
      .eq("divisi_id", id);
    if (jabatanError) return databaseError(jabatanError);

    const { error: karyawanError } = await service.client
      .from("karyawan")
      .update({ divisi_nama: update.nama })
      .eq("divisi_id", id);
    if (karyawanError) return databaseError(karyawanError);
  }

  return NextResponse.json({ divisi: toDivisi(data as DivisiRow) });
}

export async function DELETE(_request: NextRequest, { params }: RouteContext) {
  const auth = await requireRoles(["admin"]);
  if ("error" in auth) return auth.error;

  const { id } = await params;
  const service = getServiceClient();
  if ("error" in service) return service.error;

  const { error } = await service.client.from("divisi").delete().eq("id", id);
  if (error) return databaseError(error);

  return NextResponse.json({ success: true });
}
