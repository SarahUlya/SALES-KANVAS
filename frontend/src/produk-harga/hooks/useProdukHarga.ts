import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type {
  ProdukHarga,
  ProdukHargaPayload,
  UpdateProdukHargaForProductPayload,
} from "../types/produkHarga.types";

const URL = "/produk-harga";
const KEY = ["produk-harga"];

export function useProdukHargaList() {
  return useQuery({
    queryKey: KEY,
    queryFn: () => api<ProdukHarga[]>(URL),
  });
}

export function useCreateProdukHarga() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (payload: ProdukHargaPayload) =>
      api<ProdukHarga[]>(URL, {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useUpdateProdukHargaForProduct() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: ({
      id_produk,
      ...payload
    }: UpdateProdukHargaForProductPayload & { id_produk: number }) =>
      api<ProdukHarga[]>(`${URL}/produk/${id_produk}`, {
        method: "PUT",
        body: JSON.stringify(payload),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}
