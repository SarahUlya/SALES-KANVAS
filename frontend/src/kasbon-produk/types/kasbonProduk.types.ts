export type DetailKasbonProdukPayload = {
  id_produk: number;
  qty: number;
};

export type KasbonProdukPayload = {
  id_karyawan: number;
  tanggal: string;
  status: string;
  keterangan?: string;
  detailKasbonProduk: DetailKasbonProdukPayload[];
};

export type DetailKasbonProduk = {
  id_detail_kasbon: number;
  id_kasbon_produk: number;
  id_produk: number;
  qty: number;
  produk?: {
    id_produk: number;
    nama_produk?: string;
  };
};

export type KasbonProduk = {
  id_kasbon_produk: number;
  id_rencana?: number | null;
  id_karyawan: number;
  tanggal: string;
  status: string;
  keterangan: string | null;
  detailKasbonProduk?: DetailKasbonProduk[];
  karyawan?: {
    id_karyawan: number;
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

export type KasbonTerpaduPayload = {
  id_rencana: number;
  kasbonProduk: {
    id_karyawan: number;
    tanggal: string;
    keterangan?: string;
    detailKasbonProduk: Array<{
      id_produk: number;
      qty: number;
    }>;
  };
  kasbonOperasional: {
    id_karyawan: number;
    tanggal: string;
    jumlah: number;
    keterangan?: string;
  };
};

export type OnloadingKasbonProdukPayload = {
  id_gudang: number;
};

export type KasbonTerpaduResponse = {
  kasbonProduk: KasbonProduk;
  kasbonOperasional: import("@/kasbon-operasional/types/kasbonOperasional.types").KasbonOperasional;
};
