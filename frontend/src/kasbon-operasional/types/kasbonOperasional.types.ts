export type KasbonOperasional = {
  id_kasbon_operasional: number;
  id_karyawan: number;
  id_rencana?: number | null;
  tanggal: string;
  jumlah: string | number;
  total_pengeluaran?: string | number | null;
  sisa_uang?: string | number | null;
  tanggal_settlement?: string | null;
  keterangan: string | null;
  status: string;
  karyawan: {
    id_karyawan?: number;
    nama?: string;
  };
  rencanaKanvas?: {
    id_rencana: number;
    tanggal?: string | null;
    wilayahKanvas?: {
      nama_wilayah?: string | null;
    } | null;
  } | null;
};

export type KasbonOperasionalPayload = {
  id_karyawan: number;
  tanggal: string;
  jumlah: number;
  keterangan: string | null;
};

export type SettleKasbonOperasionalPayload = {
  id: number;
  total_pengeluaran: number;
};
