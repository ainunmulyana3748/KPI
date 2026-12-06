import { NextRequest, NextResponse } from "next/server";
import { buildKaryawanColumns } from "@/lib/karyawan-server";
import { databaseError, getServiceClient, readJsonBody, requireRoles } from "@/lib/kpi-server";
import { masterSelect, toKaryawan, type KaryawanRow } from "@/lib/kpi-mappers";

type RouteContext = { params: Promise<{ id: string }> };

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function PUT(request: NextRequest, { params }: RouteContext) {
  const auth = await requireRoles(["admin"]);
  if ("error" in auth) return auth.error;

  const { id } = await params;
  const body = await readJsonBody(request);
  if (!body) return NextResponse.json({ error: "Data karyawan tidak valid." }, { status: 400 });

  const service = getServiceClient();
  if ("error" in service) return service.error;

  const result = await buildKaryawanColumns(service.client, body);
  if ("error" in result) return NextResponse.json({ error: result.error }, { status: 400 });
  if (Object.keys(result.columns).length === 0) {
    return NextResponse.json({ error: "Tidak ada perubahan yang dikirim." }, { status: 400 });
  }

  const { data, error } = await service.client
    .from("karyawan")
    .update(result.columns)
    .eq("id", id)
    .select(masterSelect.karyawan)
    .maybeSingle();
  if (error) return databaseError(error);
  if (!data) return NextResponse.json({ error: "Karyawan tidak ditemukan." }, { status: 404 });

  // Keep the login account's copy of name, NIK, and role in step with the employee record.
  const accountColumns: Record<string, string> = {};
  if (result.columns.nama) accountColumns.karyawan_nama = result.columns.nama;
  if (result.columns.nik) accountColumns.karyawan_nik = result.columns.nik;
  if (result.columns.role) accountColumns.role = result.columns.role;
  if (Object.keys(accountColumns).length > 0) {
    const { error: accountError } = await service.client
      .from("user_accounts")
      .update(accountColumns)
      .eq("karyawan_id", id);
    if (accountError) return databaseError(accountError);
  }

  return NextResponse.json({ karyawan: toKaryawan(data as KaryawanRow) });
}

export async function DELETE(_request: NextRequest, { params }: RouteContext) {
  const auth = await requireRoles(["admin"]);
  if ("error" in auth) return auth.error;

  const { id } = await params;
  if (id === auth.requester.karyawanId) {
    return NextResponse.json({ error: "Anda tidak dapat menghapus data karyawan Anda sendiri." }, { status: 400 });
  }

  const service = getServiceClient();
  if ("error" in service) return service.error;
  const client = service.client;

  const { data: accounts, error: accountsError } = await client
    .from("user_accounts")
    .select("id")
    .eq("karyawan_id", id);
  if (accountsError) return databaseError(accountsError);

  const { error: penilaianError } = await client.from("kpi_evaluations").delete().eq("karyawan_id", id);
  if (penilaianError) return databaseError(penilaianError);

  const { error: accountDeleteError } = await client.from("user_accounts").delete().eq("karyawan_id", id);
  if (accountDeleteError) return databaseError(accountDeleteError);

  const { error } = await client.from("karyawan").delete().eq("id", id);
  if (error) return databaseError(error);

  for (const account of accounts ?? []) {
    if (uuidPattern.test(account.id)) {
      await client.auth.admin.deleteUser(account.id);
    }
  }

  return NextResponse.json({ success: true });
}
