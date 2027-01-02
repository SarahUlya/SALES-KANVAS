import type { Outlet as OutletRef } from "@/master/outlet/types/outlet.types";

export type Outlet = OutletRef;

export type RiwayatPembayaran = {
  id_pembayaran: number;
  id_invoice: number;
  tanggal: string;
  jumlah: number;
  metode: string;
};

export type KartuPiutangSummary = {
  id_invoice: number;
  tanggal: string;
  id_outlet: number;
  outlet: Outlet | null;
  id_rencana: number;
  rencanaKanvas: {
    id_rencana: number;
    status: string;
  } | null;
  total_tagihan: number;
  total_pembayaran: number;
  sisa_piutang: number;
  status_pembayaran: "BELUM BAYAR" | "DIBAYAR SEBAGIAN" | "LUNAS";
  riwayat_pembayaran: RiwayatPembayaran[];
};

export type KartuPiutangPayload = {
  id_outlet: number;
  id_invoice: number;
  tanggal: string;
  debit: number;
  kredit: number;
  keterangan?: string | null;
};

export type UpdateKartuPiutangPayload = Partial<KartuPiutangPayload>;

export type KartuPiutang = {
  id_piutang: number;
  id_outlet: number;
  id_invoice: number;
  tanggal: string;
  debit: string | number;
  kredit: string | number;
  keterangan: string | null;
  outlet: Outlet | null;
  invoice: any | null;
};
