export type Outlet = {
  id_outlet: number;
  id_wilayah: number;
  id_tipe_harga: number;
  nama_outlet: string;
  alamat: string;
  no_hp: string | null;
  tipeHarga: {
    id_tipe_harga: number;
    nama_tipe: string;
  };
};

export type OutletCreatePayload = {
  id_wilayah: number;
  id_tipe_harga: number;
  nama_outlet: string;
  alamat: string;
  no_hp?: string | null;
};

export type OutletUpdatePayload = Partial<OutletCreatePayload>;
