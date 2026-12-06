import { NextRequest, NextResponse } from "next/server";
import { buildKaryawanColumns, requiredKaryawanFields } from "@/lib/karyawan-server";
import { databaseError, getServiceClient, readJsonBody, requireRoles } from "@/lib/kpi-server";
import { masterSelect, toKaryawan, type KaryawanRow } from "@/lib/kpi-mappers";

export async function POST(request: NextRequest) {
  const auth = await requireRoles(["admin"]);
  if ("error" in auth) return auth.error;

  const body = await readJsonBody(request);
  if (!body || !requiredKaryawanFields.every((field) => field in body)) {
    return NextResponse.json({ error: "Lengkapi data karyawan dengan benar." }, { status: 400 });
  }

  const service = getServiceClient();
  if ("error" in service) return service.error;

  const result = await buildKaryawanColumns(service.client, body);
  if ("error" in result) return NextResponse.json({ error: result.error }, { status: 400 });

  const { data, error } = await service.client
    .from("karyawan")
    .insert({
      id: `emp-${Date.now()}`,
      phone: "",
      alamat: "",
      status: "Aktif",
      avatar: null,
      ...result.columns,
    })
    .select(masterSelect.karyawan)
    .single();
  if (error) return databaseError(error);

  return NextResponse.json({ karyawan: toKaryawan(data as KaryawanRow) }, { status: 201 });
}
