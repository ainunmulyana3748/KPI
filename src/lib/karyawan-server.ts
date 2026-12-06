import type { SupabaseClient } from "@supabase/supabase-js";
import { readText } from "@/lib/kpi-server";
import type { Role } from "@/types/kpi";

const roles: Role[] = ["admin", "manager", "staff"];
const statuses = ["Aktif", "Non Aktif"];
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/;

export const requiredKaryawanFields = [
  "nik",
  "nama",
  "divisiId",
  "jabatanId",
  "email",
  "tanggalBergabung",
  "role",
];

export type KaryawanColumns = Record<string, string | null>;

// Builds only the database columns present in the body, so PUT can update partially.
export async function buildKaryawanColumns(
  client: SupabaseClient,
  body: Record<string, unknown>,
): Promise<{ columns: KaryawanColumns } | { error: string }> {
  const columns: KaryawanColumns = {};

  if ("nik" in body) {
    const nik = readText(body, "nik", 64);
    if (!nik) return { error: "NIK wajib diisi (maksimal 64 karakter)." };
    columns.nik = nik;
  }
  if ("nama" in body) {
    const nama = readText(body, "nama", 160);
    if (!nama) return { error: "Nama wajib diisi (maksimal 160 karakter)." };
    columns.nama = nama;
  }
  if ("email" in body) {
    const email = readText(body, "email", 160);
    if (!emailPattern.test(email)) return { error: "Format email tidak valid." };
    columns.email = email;
  }
  if ("phone" in body) columns.phone = readText(body, "phone", 30);
  if ("alamat" in body) columns.alamat = readText(body, "alamat", 300);
  if ("tanggalBergabung" in body) {
    const tanggal = readText(body, "tanggalBergabung", 10);
    if (!isoDatePattern.test(tanggal) || Number.isNaN(Date.parse(tanggal))) {
      return { error: "Tanggal bergabung tidak valid." };
    }
    columns.tanggal_bergabung = tanggal;
  }
  if ("status" in body) {
    const status = readText(body, "status", 20);
    if (!statuses.includes(status)) return { error: "Status karyawan tidak valid." };
    columns.status = status;
  }
  if ("role" in body) {
    const role = readText(body, "role", 20);
    if (!roles.includes(role as Role)) return { error: "Role tidak valid." };
    columns.role = role;
  }
  if ("avatar" in body) columns.avatar = readText(body, "avatar", 500) || null;

  if ("divisiId" in body) {
    const divisiId = readText(body, "divisiId", 64);
    const { data: divisi } = await client
      .from("divisi")
      .select("nama")
      .eq("id", divisiId)
      .maybeSingle();
    if (!divisi) return { error: "Divisi tidak ditemukan." };
    columns.divisi_id = divisiId;
    columns.divisi_nama = divisi.nama;
  }

  if ("jabatanId" in body) {
    const jabatanId = readText(body, "jabatanId", 64);
    const { data: jabatan } = await client
      .from("jabatan")
      .select("nama")
      .eq("id", jabatanId)
      .maybeSingle();
    if (!jabatan) return { error: "Jabatan tidak ditemukan." };
    columns.jabatan_id = jabatanId;
    columns.jabatan_nama = jabatan.nama;
  }

  return { columns };
}
