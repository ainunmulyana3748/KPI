"use client";

import React, { createContext, useContext, useState, useEffect, useRef } from "react";
import useSWR from "swr";
import {
  Divisi,
  Jabatan,
  Karyawan,
  IndikatorKpi,
  PeriodePenilaian,
  PenilaianKinerja,
  UserAccount,
} from "@/types/kpi";
import { createClient } from "@/lib/supabase/client";
import { INITIAL_USERS } from "@/lib/initial-data";
import {
  fetchDivisi,
  fetchIndikator,
  fetchJabatan,
  fetchKaryawan,
  fetchPenilaian,
  fetchUserAccounts,
} from "@/lib/kpi-data";

type MutationResult = { success: boolean; message?: string };
type HttpMethod = "POST" | "PUT" | "DELETE";

const NO_DIVISI: Divisi[] = [];
const NO_JABATAN: Jabatan[] = [];
const NO_KARYAWAN: Karyawan[] = [];
const NO_INDIKATOR: IndikatorKpi[] = [];
const NO_PERIODE: PeriodePenilaian[] = [];
const NO_PENILAIAN: PenilaianKinerja[] = [];
const NO_USERS: UserAccount[] = [];

async function fetchPeriodeList(url: string): Promise<PeriodePenilaian[]> {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Gagal memuat periode penilaian");
  const result = (await response.json()) as { periode: PeriodePenilaian[] };
  return result.periode;
}

async function sendMutation(url: string, method: HttpMethod, body?: unknown): Promise<MutationResult> {
  try {
    const response = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const result = (await response.json().catch(() => ({}))) as { error?: string };
    if (!response.ok) return { success: false, message: result.error ?? "Permintaan gagal." };
    return { success: true };
  } catch {
    return { success: false, message: "Tidak dapat terhubung ke server. Coba lagi." };
  }
}

// Sends the change to the server, then refreshes the affected cached lists from the database.
async function runMutation(
  url: string,
  method: HttpMethod,
  body: unknown,
  revalidate: () => Promise<unknown>,
): Promise<MutationResult> {
  const result = await sendMutation(url, method, body);
  if (result.success) await revalidate();
  return result;
}

interface QuarterStats {
  periodeNama: string;
  quartalLabel: string;
  totalEvaluasi: number;
  avgScore: number;
  highest: { score: number; karyawanNama: string; divisiNama: string } | null;
  lowest: { score: number; karyawanNama: string; divisiNama: string } | null;
  distribusi: {
    sangatBaik: number;
    baik: number;
    cukup: number;
    kurang: number;
    sangatKurang: number;
  };
}

interface AppContextType {
  // Current session
  currentUser: UserAccount;
  authStatus: "loading" | "signed-in" | "signed-out" | "unlinked";
  signOut: () => Promise<void>;

  // Navigation & Page loading
  activeTab: string;
  setActiveTabWithTransition: (newTab: string) => void;
  isLoadingPage: boolean;
  selectedKaryawanDetailId: string | null;
  setSelectedKaryawanDetailId: (id: string | null) => void;
  selectedPenilaianDetailId: string | null;
  setSelectedPenilaianDetailId: (id: string | null) => void;
  selectedNilaiInputTarget: { karyawanId: string; periodeId: string } | null;
  setSelectedNilaiInputTarget: (
    target: { karyawanId: string; periodeId: string } | null
  ) => void;

  // Indicator weight reminder modal
  showIndicatorReminderModal: boolean;
  pendingTabTarget: string | null;
  confirmNavigateAwayFromIndicators: () => void;
  cancelNavigateAwayFromIndicators: () => void;

  // Data states
  divisiList: Divisi[];
  jabatanList: Jabatan[];
  karyawanList: Karyawan[];
  indikatorList: IndikatorKpi[];
  periodeList: PeriodePenilaian[];
  userList: UserAccount[];
  penilaianList: PenilaianKinerja[];

  // Computed
  totalBobotIndikator: number;
  isBobot100: boolean;
  activePeriode: PeriodePenilaian | undefined;
  previousCompletedPeriode: PeriodePenilaian | undefined;
  getQuarterStats: (periodeId?: string) => QuarterStats;

  // CRUD Divisi
  addDivisi: (data: Omit<Divisi, "id">) => Promise<MutationResult>;
  updateDivisi: (id: string, data: Partial<Divisi>) => Promise<MutationResult>;
  deleteDivisi: (id: string) => Promise<MutationResult>;

  // CRUD Jabatan
  addJabatan: (data: Omit<Jabatan, "id">) => Promise<MutationResult>;
  updateJabatan: (id: string, data: Partial<Jabatan>) => Promise<MutationResult>;
  deleteJabatan: (id: string) => Promise<MutationResult>;

  // CRUD Karyawan
  addKaryawan: (data: Omit<Karyawan, "id">) => Promise<MutationResult>;
  updateKaryawan: (id: string, data: Partial<Karyawan>) => Promise<MutationResult>;
  deleteKaryawan: (id: string) => Promise<MutationResult>;

  // CRUD Indikator
  addIndikator: (data: Omit<IndikatorKpi, "id">) => Promise<MutationResult>;
  updateIndikator: (id: string, data: Partial<IndikatorKpi>) => Promise<MutationResult>;
  deleteIndikator: (id: string) => Promise<MutationResult>;

  // CRUD Periode
  addPeriode: (data: Omit<PeriodePenilaian, "id">) => Promise<MutationResult>;
  updatePeriode: (id: string, data: Partial<PeriodePenilaian>) => Promise<MutationResult>;
  deletePeriode: (id: string) => Promise<MutationResult>;

  // Akun Pengguna: created and edited through /api/auth/accounts; these refresh the list
  addUser: (data: Omit<UserAccount, "id"> & { id?: string }) => void;
  updateUser: (id: string, data: Partial<UserAccount>) => void;
  deleteUser: (id: string) => void;

  // Penilaian Operations
  savePenilaian: (penilaian: PenilaianKinerja) => Promise<MutationResult>;
  getPenilaianByKaryawan: (karyawanId: string) => PenilaianKinerja[];
  getPenilaianForManager: (managerKaryawanId: string, periodeId: string) => {
    karyawan: Karyawan;
    penilaian: PenilaianKinerja | null;
    status: "Sudah Dinilai" | "Belum Dinilai";
    nilaiAkhir: number | null;
  }[];

}

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [authStatus, setAuthStatus] = useState<AppContextType["authStatus"]>("loading");
  const loadedUserIdRef = useRef<string | null>(null);

  // States
  const [currentUser, setCurrentUser] = useState<UserAccount>(INITIAL_USERS[0]);
  const [initialTabFromUrl] = useState<string | null>(() =>
    typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("tab"),
  );
  const restoredTabRef = useRef<string | null>(initialTabFromUrl);
  const [activeTab, setActiveTab] = useState<string>(initialTabFromUrl ?? "dashboard");
  const [isLoadingPage, setIsLoadingPage] = useState<boolean>(false);
  const [selectedKaryawanDetailId, setSelectedKaryawanDetailId] = useState<string | null>(null);
  const [selectedPenilaianDetailId, setSelectedPenilaianDetailId] = useState<string | null>(null);
  const [selectedNilaiInputTarget, setSelectedNilaiInputTarget] = useState<{
    karyawanId: string;
    periodeId: string;
  } | null>(null);

  // Reminder modal state
  const [showIndicatorReminderModal, setShowIndicatorReminderModal] = useState(false);
  const [pendingTabTarget, setPendingTabTarget] = useState<string | null>(null);

  // Data from the database; lists load only once the session is confirmed
  const isSignedIn = authStatus === "signed-in";
  const isAdmin = currentUser.role === "admin";
  const { data: divisiData, mutate: mutateDivisi } = useSWR<Divisi[]>(
    isSignedIn ? "divisi" : null,
    fetchDivisi,
  );
  const { data: jabatanData, mutate: mutateJabatan } = useSWR<Jabatan[]>(
    isSignedIn ? "jabatan" : null,
    fetchJabatan,
  );
  const { data: karyawanData, mutate: mutateKaryawan } = useSWR<Karyawan[]>(
    isSignedIn ? "karyawan" : null,
    fetchKaryawan,
  );
  const { data: indikatorData, mutate: mutateIndikator } = useSWR<IndikatorKpi[]>(
    isSignedIn ? "indikator" : null,
    fetchIndikator,
  );
  const { data: periodeData, mutate: mutatePeriode } = useSWR<PeriodePenilaian[]>(
    isSignedIn ? "/api/periode" : null,
    fetchPeriodeList,
  );
  const { data: penilaianData, mutate: mutatePenilaian } = useSWR<PenilaianKinerja[]>(
    isSignedIn ? "penilaian" : null,
    fetchPenilaian,
  );
  const { data: accountData, mutate: mutateAccounts } = useSWR<UserAccount[]>(
    isSignedIn && isAdmin ? "user-accounts" : null,
    fetchUserAccounts,
  );

  const divisiList = divisiData ?? NO_DIVISI;
  const jabatanList = jabatanData ?? NO_JABATAN;
  const karyawanList = karyawanData ?? NO_KARYAWAN;
  const indikatorList = indikatorData ?? NO_INDIKATOR;
  const periodeList = periodeData ?? NO_PERIODE;
  const penilaianList = penilaianData ?? NO_PENILAIAN;
  const userList = isAdmin ? accountData ?? NO_USERS : [currentUser];

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("tab") === activeTab) return;
    url.searchParams.set("tab", activeTab);
    window.history.replaceState(window.history.state, "", url);
  }, [activeTab]);

  useEffect(() => {
    const supabase = createClient();
    let active = true;

    const loadAccount = async (authUser: { id: string; email?: string }) => {
      const { data, error } = await supabase
        .from("user_accounts")
        .select("id, username, email, role, karyawan_id, karyawan_nik, karyawan_nama, avatar")
        .eq("id", authUser.id)
        .maybeSingle();

      if (!active) return;
      if (error || !data || !["admin", "manager", "staff"].includes(data.role)) {
        setAuthStatus("unlinked");
        return;
      }

      const account: UserAccount = {
        id: data.id,
        username: data.username,
        email: data.email || authUser.email || "",
        role: data.role as UserAccount["role"],
        karyawanId: data.karyawan_id,
        karyawanNik: data.karyawan_nik,
        karyawanNama: data.karyawan_nama,
        avatar: data.avatar || undefined,
      };

      const isNewSession = loadedUserIdRef.current !== account.id;
      loadedUserIdRef.current = account.id;
      setCurrentUser(account);
      if (isNewSession) {
        const defaultTab =
          account.role === "admin"
            ? "dashboard"
            : account.role === "manager"
              ? "manager-dashboard"
              : "karyawan-dashboard";
        setActiveTab(restoredTabRef.current ?? defaultTab);
        restoredTabRef.current = null;
      }
      setAuthStatus("signed-in");
    };

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session?.user) {
        loadedUserIdRef.current = null;
        setAuthStatus("signed-out");
        return;
      }
      if (session.user.id === loadedUserIdRef.current) return;
      setAuthStatus("loading");
      window.setTimeout(() => void loadAccount(session.user), 0);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const signOut = async () => {
    await createClient().auth.signOut();
    setAuthStatus("signed-out");
    setCurrentUser(INITIAL_USERS[0]);
    setActiveTab("dashboard");
  };

  // Total Indicator Weight
  const totalBobotIndikator = indikatorList.reduce((acc, curr) => acc + (Number(curr.bobot) || 0), 0);
  const isBobot100 = totalBobotIndikator === 100;

  // Active & Completed Period
  const activePeriode = periodeList.find((p) => p.status === "Aktif");
  const previousCompletedPeriode =
    periodeList.find((p) => p.status === "Complete" && p.quartal === "Q1") ||
    periodeList.find((p) => p.status === "Complete") ||
    periodeList[0];

  // Navigation with loading transition & weight check
  const setActiveTabWithTransition = (newTab: string) => {
    if (activeTab === newTab) return;

    // Check if moving away from indikator and bobot != 100
    if (activeTab === "indikator" && newTab !== "indikator" && !isBobot100) {
      setPendingTabTarget(newTab);
      setShowIndicatorReminderModal(true);
      return;
    }

    setIsLoadingPage(true);
    setTimeout(() => {
      setActiveTab(newTab);
      setIsLoadingPage(false);
    }, 280); // Smooth Indonesian page transition
  };

  const confirmNavigateAwayFromIndicators = () => {
    setShowIndicatorReminderModal(false);
    if (pendingTabTarget) {
      setIsLoadingPage(true);
      setTimeout(() => {
        setActiveTab(pendingTabTarget);
        setPendingTabTarget(null);
        setIsLoadingPage(false);
      }, 280);
    }
  };

  const cancelNavigateAwayFromIndicators = () => {
    setShowIndicatorReminderModal(false);
    setPendingTabTarget(null);
  };

  // Quarter evaluation stats for Dashboard
  const getQuarterStats = (periodeId?: string): QuarterStats => {
    const targetPeriod =
      (periodeId ? periodeList.find((p) => p.id === periodeId) : null) ||
      previousCompletedPeriode ||
      periodeList[0];

    const evals = penilaianList.filter(
      (p) => p.periodeId === targetPeriod?.id && p.status === "Sudah Dinilai"
    );

    if (evals.length === 0) {
      return {
        periodeNama: targetPeriod?.namaPeriode ?? "",
        quartalLabel: targetPeriod?.quartalLabel ?? "",
        totalEvaluasi: 0,
        avgScore: 0,
        highest: null,
        lowest: null,
        distribusi: { sangatBaik: 0, baik: 0, cukup: 0, kurang: 0, sangatKurang: 0 },
      };
    }

    const totalScore = evals.reduce((sum, e) => sum + e.nilaiAkhir, 0);
    const avgScore = Math.round((totalScore / evals.length) * 10) / 10;

    const sorted = [...evals].sort((a, b) => b.nilaiAkhir - a.nilaiAkhir);
    const highestEval = sorted[0];
    const lowestEval = sorted[sorted.length - 1];

    const distribusi = {
      sangatBaik: evals.filter((e) => e.kategori === "Sangat Baik").length,
      baik: evals.filter((e) => e.kategori === "Baik").length,
      cukup: evals.filter((e) => e.kategori === "Cukup").length,
      kurang: evals.filter((e) => e.kategori === "Kurang").length,
      sangatKurang: evals.filter((e) => e.kategori === "Sangat Kurang").length,
    };

    return {
      periodeNama: targetPeriod?.namaPeriode ?? "",
      quartalLabel: targetPeriod?.quartalLabel ?? "",
      totalEvaluasi: evals.length,
      avgScore,
      highest: highestEval
        ? {
            score: highestEval.nilaiAkhir,
            karyawanNama: highestEval.karyawanNama,
            divisiNama: highestEval.divisiNama,
          }
        : null,
      lowest: lowestEval
        ? {
            score: lowestEval.nilaiAkhir,
            karyawanNama: lowestEval.karyawanNama,
            divisiNama: lowestEval.divisiNama,
          }
        : null,
      distribusi,
    };
  };

  // Divisi CRUD: stored through /api/divisi
  const addDivisi = (data: Omit<Divisi, "id">) =>
    runMutation("/api/divisi", "POST", data, () => mutateDivisi());

  const updateDivisi = (id: string, data: Partial<Divisi>) =>
    runMutation(`/api/divisi/${encodeURIComponent(id)}`, "PUT", data, () =>
      Promise.all([mutateDivisi(), mutateJabatan(), mutateKaryawan()]),
    );

  const deleteDivisi = (id: string) =>
    runMutation(`/api/divisi/${encodeURIComponent(id)}`, "DELETE", undefined, () => mutateDivisi());

  // Jabatan CRUD: stored through /api/jabatan
  const addJabatan = (data: Omit<Jabatan, "id">) =>
    runMutation("/api/jabatan", "POST", data, () => mutateJabatan());

  const updateJabatan = (id: string, data: Partial<Jabatan>) =>
    runMutation(`/api/jabatan/${encodeURIComponent(id)}`, "PUT", data, () =>
      Promise.all([mutateJabatan(), mutateKaryawan()]),
    );

  const deleteJabatan = (id: string) =>
    runMutation(`/api/jabatan/${encodeURIComponent(id)}`, "DELETE", undefined, () => mutateJabatan());

  // Karyawan CRUD: stored through /api/karyawan; deleting also removes the login account
  const addKaryawan = (data: Omit<Karyawan, "id">) =>
    runMutation("/api/karyawan", "POST", data, () => mutateKaryawan());

  const updateKaryawan = (id: string, data: Partial<Karyawan>) =>
    runMutation(`/api/karyawan/${encodeURIComponent(id)}`, "PUT", data, () =>
      Promise.all([mutateKaryawan(), mutateAccounts()]),
    );

  const deleteKaryawan = (id: string) =>
    runMutation(`/api/karyawan/${encodeURIComponent(id)}`, "DELETE", undefined, () =>
      Promise.all([mutateKaryawan(), mutateAccounts(), mutatePenilaian()]),
    );

  // Indikator KPI CRUD: stored through /api/indikator, which enforces the 100% weight limit
  const addIndikator = (data: Omit<IndikatorKpi, "id">) =>
    runMutation("/api/indikator", "POST", data, () => mutateIndikator());

  const updateIndikator = (id: string, data: Partial<IndikatorKpi>) =>
    runMutation(`/api/indikator/${encodeURIComponent(id)}`, "PUT", data, () => mutateIndikator());

  const deleteIndikator = (id: string) =>
    runMutation(`/api/indikator/${encodeURIComponent(id)}`, "DELETE", undefined, () => mutateIndikator());

  // Periode CRUD: validated and stored on the server via /api/periode
  const addPeriode = (data: Omit<PeriodePenilaian, "id">) =>
    runMutation("/api/periode", "POST", data, () => mutatePeriode());

  const updatePeriode = (id: string, data: Partial<PeriodePenilaian>) =>
    runMutation(`/api/periode/${encodeURIComponent(id)}`, "PUT", data, () => mutatePeriode());

  const deletePeriode = (id: string) =>
    runMutation(`/api/periode/${encodeURIComponent(id)}`, "DELETE", undefined, () => mutatePeriode());

  // Akun Pengguna: the server writes happen in /api/auth/accounts; these keep the list in sync
  const addUser = () => {
    void mutateAccounts();
  };

  const updateUser = (id: string, data: Partial<UserAccount>) => {
    setCurrentUser((account) => (account.id === id ? { ...account, ...data } : account));
    void mutateAccounts();
  };

  const deleteUser = () => {
    void mutateAccounts();
  };

  // Penilaian Operations: stored through /api/penilaian
  const savePenilaian = (penilaian: PenilaianKinerja) =>
    runMutation("/api/penilaian", "PUT", penilaian, () => mutatePenilaian());

  const getPenilaianByKaryawan = (karyawanId: string) => {
    return penilaianList.filter((p) => p.karyawanId === karyawanId);
  };

  const getPenilaianForManager = (managerKaryawanId: string, periodeId: string) => {
    // Find manager's divisi
    const manager = karyawanList.find((k) => k.id === managerKaryawanId);
    if (!manager) return [];

    // Subordinates in the same divisi (excluding manager themself or including all divisi members)
    const subordinates = karyawanList.filter(
      (k) => k.divisiId === manager.divisiId && k.id !== managerKaryawanId
    );

    return subordinates.map((emp) => {
      const p = penilaianList.find(
        (evalItem) => evalItem.karyawanId === emp.id && evalItem.periodeId === periodeId
      );
      return {
        karyawan: emp,
        penilaian: p || null,
        status: p && p.status === "Sudah Dinilai" ? ("Sudah Dinilai" as const) : ("Belum Dinilai" as const),
        nilaiAkhir: p ? p.nilaiAkhir : null,
      };
    });
  };

  return (
    <AppContext.Provider
      value={{
        currentUser,
        authStatus,
        signOut,
        activeTab,
        setActiveTabWithTransition,
        isLoadingPage,
        selectedKaryawanDetailId,
        setSelectedKaryawanDetailId,
        selectedPenilaianDetailId,
        setSelectedPenilaianDetailId,
        selectedNilaiInputTarget,
        setSelectedNilaiInputTarget,
        showIndicatorReminderModal,
        pendingTabTarget,
        confirmNavigateAwayFromIndicators,
        cancelNavigateAwayFromIndicators,
        divisiList,
        jabatanList,
        karyawanList,
        indikatorList,
        periodeList,
        userList,
        penilaianList,
        totalBobotIndikator,
        isBobot100,
        activePeriode,
        previousCompletedPeriode,
        getQuarterStats,
        addDivisi,
        updateDivisi,
        deleteDivisi,
        addJabatan,
        updateJabatan,
        deleteJabatan,
        addKaryawan,
        updateKaryawan,
        deleteKaryawan,
        addIndikator,
        updateIndikator,
        deleteIndikator,
        addPeriode,
        updatePeriode,
        deletePeriode,
        addUser,
        updateUser,
        deleteUser,
        savePenilaian,
        getPenilaianByKaryawan,
        getPenilaianForManager,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error("useApp must be used within an AppProvider");
  }
  return context;
}
