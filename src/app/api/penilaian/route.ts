import { NextRequest, NextResponse } from "next/server";
import { databaseError, getServiceClient, readJsonBody, readText, requireRoles } from "@/lib/kpi-server";
import type { PenilaianKinerja } from "@/types/kpi";

export async function PUT(request: NextRequest) {
  const auth = await requireRoles(["admin", "manager"]);
  if ("error" in auth) return auth.error;
  const { requester } = auth;

  const body = await readJsonBody(request);
  if (!body) return NextResponse.json({ error: "Data penilaian tidak valid." }, { status: 400 });

  const id = readText(body, "id", 64);
  const karyawanId = readText(body, "karyawanId", 64);
  const periodeId = readText(body, "periodeId", 64);
  const penilaiId = readText(body, "penilaiId", 64);
  const nilaiAkhir = Number(body.nilaiAkhir);
  if (!id || !karyawanId || !periodeId || !penilaiId || !Number.isFinite(nilaiAkhir)) {
    return NextResponse.json({ error: "Data penilaian belum lengkap." }, { status: 400 });
  }

  const service = getServiceClient();
  if ("error" in service) return service.error;
  const client = service.client;

  if (requester.role === "manager") {
    if (!requester.karyawanId) {
      return NextResponse.json({ error: "Akun manager belum terhubung dengan data karyawan." }, { status: 403 });
    }
    const { data: people, error: peopleError } = await client
      .from("karyawan")
      .select("id, divisi_id")
      .in("id", [requester.karyawanId, karyawanId]);
    if (peopleError) return databaseError(peopleError);

    const managerDivisi = people?.find((p) => p.id === requester.karyawanId)?.divisi_id;
    const targetDivisi = people?.find((p) => p.id === karyawanId)?.divisi_id;
    if (!managerDivisi || managerDivisi !== targetDivisi) {
      return NextResponse.json(
        { error: "Manager hanya dapat menilai karyawan di divisinya sendiri." },
        { status: 403 },
      );
    }
  }

  const penilaian = { ...body, id, karyawanId, periodeId, penilaiId, nilaiAkhir } as unknown as PenilaianKinerja;
  const { error } = await client.from("kpi_evaluations").upsert(
    {
      id,
      karyawan_id: karyawanId,
      periode_id: periodeId,
      penilai_id: penilaiId,
      data: penilaian,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "karyawan_id,periode_id" },
  );
  if (error) return databaseError(error);

  return NextResponse.json({ penilaian });
}
