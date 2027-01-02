import type { Employee } from "@/master/employee/types/employee.types";
import type { MarketArea } from "@/master/market-area/types/marketArea.types";
import type { Outlet } from "@/master/outlet/types/outlet.types";
import type { Vehicle } from "@/master/vehicle/types/vehicle.types";

export const PLAN_STATUSES = [
  "DRAFT",
  "DISETUJUI",
  "BATAL",
  "REVISI",
  "LOADING",
  "KOMPLIT",
] as const;
export type PlanStatus = (typeof PLAN_STATUSES)[number];

export type PlanOutletPayload = {
  id_outlet: number;
  urutan: number;
};

export type PlanOutlet = PlanOutletPayload & {
  id_detail_rencana: number;
  outlet: Outlet | null;
};

export type PlanMemberPayload = {
  id_karyawan: number;
  role: string;
  is_primary?: boolean;
};

export type PlanMember = PlanMemberPayload & {
  id_anggota?: number;
  id_rencana?: number;
  karyawan: Employee | null;
};

export type PlanKasbonProdukDetail = {
  id_detail_kasbon: number;
  id_produk: number;
  qty: number;
  produk?: {
    id_produk: number;
    nama_produk?: string;
  };
};

export type PlanKasbonProduk = {
  id_kasbon_produk: number;
  id_karyawan: number;
  tanggal: string;
  status: string;
  keterangan: string | null;
  karyawan?: {
    id_karyawan: number;
    nama?: string;
  };
  detailKasbonProduk?: PlanKasbonProdukDetail[];
};

export type PlanKasbonOperasional = {
  id_kasbon_operasional: number;
  id_karyawan: number;
  tanggal: string;
  jumlah: string | number;
  total_pengeluaran?: string | number | null;
  sisa_uang?: string | number | null;
  tanggal_settlement?: string | null;
  status: string;
  keterangan: string | null;
  karyawan?: {
    id_karyawan: number;
    nama?: string;
  };
};

export type Plan = {
  id_rencana: number;
  id_karyawan: number;
  id_kendaraan: number;
  id_wilayah: number;
  tanggal: string;
  status: PlanStatus;
  karyawan: Employee | null;
  kendaraan: Vehicle | null;
  wilayahKanvas: MarketArea | null;
  anggota?: PlanMember[];
  detailRencana: PlanOutlet[];
  kasbonProduk?: PlanKasbonProduk | null;
  kasbonOperasional?: PlanKasbonOperasional | null;
};

export type PlanPayload = {
  anggota: PlanMemberPayload[];
  id_kendaraan: number;
  id_wilayah: number;
  tanggal: string;
  status?: PlanStatus;
  detailRencana: PlanOutletPayload[];
};

export type PlanListQuery = {
  page: number;
  limit: number;
  search?: string;
  sortOrder?: "asc" | "desc";
  status?: PlanStatus;
  tanggalStart?: string;
  tanggalEnd?: string;
  id_wilayah?: number;
};

export type PlanList = {
  items: Plan[];
  meta: { page: number; limit: number; total: number; totalPages: number };
};
