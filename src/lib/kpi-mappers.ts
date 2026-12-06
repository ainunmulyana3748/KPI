import type {
  Divisi,
  IndikatorKpi,
  Jabatan,
  Karyawan,
  Role,
  UserAccount,
} from "@/types/kpi";

export const masterSelect = {
  divisi: "id, nama, deskripsi, created_at",
  jabatan: "id, nama, divisi_id, divisi_nama, deskripsi",
  karyawan:
    "id, nik, nama, divisi_id, divisi_nama, jabatan_id, jabatan_nama, email, phone, alamat, tanggal_bergabung, status, role, avatar",
  indikator: "id, nama, tipe, bobot, target_kinerja, status",
  userAccount: "id, username, email, role, karyawan_id, karyawan_nik, karyawan_nama, avatar",
} as const;

export type DivisiRow = { id: string; nama: string; deskripsi: string; created_at: string };

export type JabatanRow = {
  id: string;
  nama: string;
  divisi_id: string;
  divisi_nama: string;
  deskripsi: string;
};

export type KaryawanRow = {
  id: string;
  nik: string;
  nama: string;
  divisi_id: string;
  divisi_nama: string;
  jabatan_id: string;
  jabatan_nama: string;
  email: string;
  phone: string;
  alamat: string;
  tanggal_bergabung: string;
  status: Karyawan["status"];
  role: Role;
  avatar: string | null;
};

export type IndikatorRow = {
  id: string;
  nama: string;
  tipe: IndikatorKpi["tipe"];
  bobot: number | string;
  target_kinerja: string;
  status: IndikatorKpi["status"];
};

export type UserAccountRow = {
  id: string;
  username: string;
  email: string;
  role: Role;
  karyawan_id: string;
  karyawan_nik: string;
  karyawan_nama: string;
  avatar: string | null;
};

export function toDivisi(row: DivisiRow): Divisi {
  return {
    id: row.id,
    nama: row.nama,
    deskripsi: row.deskripsi,
    created_at: row.created_at,
  };
}

export function toJabatan(row: JabatanRow): Jabatan {
  return {
    id: row.id,
    nama: row.nama,
    divisiId: row.divisi_id,
    divisiNama: row.divisi_nama,
    deskripsi: row.deskripsi,
  };
}

export function toKaryawan(row: KaryawanRow): Karyawan {
  return {
    id: row.id,
    nik: row.nik,
    nama: row.nama,
    divisiId: row.divisi_id,
    divisiNama: row.divisi_nama,
    jabatanId: row.jabatan_id,
    jabatanNama: row.jabatan_nama,
    email: row.email,
    phone: row.phone,
    alamat: row.alamat,
    tanggalBergabung: row.tanggal_bergabung,
    status: row.status,
    role: row.role,
    avatar: row.avatar || undefined,
  };
}

export function toIndikator(row: IndikatorRow): IndikatorKpi {
  return {
    id: row.id,
    nama: row.nama,
    tipe: row.tipe,
    bobot: Number(row.bobot),
    targetKinerja: row.target_kinerja,
    status: row.status,
  };
}

export function toUserAccount(row: UserAccountRow): UserAccount {
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    role: row.role,
    karyawanId: row.karyawan_id,
    karyawanNik: row.karyawan_nik,
    karyawanNama: row.karyawan_nama,
    avatar: row.avatar || undefined,
  };
}
