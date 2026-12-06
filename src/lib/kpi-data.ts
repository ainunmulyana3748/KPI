import { createClient } from "@/lib/supabase/client";
import {
  masterSelect,
  toDivisi,
  toIndikator,
  toJabatan,
  toKaryawan,
  toUserAccount,
  type DivisiRow,
  type IndikatorRow,
  type JabatanRow,
  type KaryawanRow,
  type UserAccountRow,
} from "@/lib/kpi-mappers";
import type { PenilaianKinerja } from "@/types/kpi";

// Reads use the signed-in browser session; row level security limits what each role can see.
async function selectRows<T>(
  table: string,
  columns: string,
  order: string,
): Promise<T[]> {
  const { data, error } = await createClient().from(table).select(columns).order(order);
  if (error) throw new Error(error.message);
  return (data ?? []) as T[];
}

export async function fetchDivisi() {
  return (await selectRows<DivisiRow>("divisi", masterSelect.divisi, "nama")).map(toDivisi);
}

export async function fetchJabatan() {
  return (await selectRows<JabatanRow>("jabatan", masterSelect.jabatan, "nama")).map(toJabatan);
}

export async function fetchKaryawan() {
  return (await selectRows<KaryawanRow>("karyawan", masterSelect.karyawan, "nama")).map(toKaryawan);
}

export async function fetchIndikator() {
  return (await selectRows<IndikatorRow>("indikator_kpi", masterSelect.indikator, "nama")).map(toIndikator);
}

export async function fetchUserAccounts() {
  return (await selectRows<UserAccountRow>("user_accounts", masterSelect.userAccount, "username")).map(
    toUserAccount,
  );
}

export async function fetchPenilaian(): Promise<PenilaianKinerja[]> {
  const { data, error } = await createClient().from("kpi_evaluations").select("data");
  if (error) throw new Error(error.message);
  return ((data ?? []) as { data: PenilaianKinerja }[]).map((row) => row.data);
}
