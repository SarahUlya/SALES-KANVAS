import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type {
  KasbonProduk,
  KasbonProdukPayload,
  KasbonTerpaduPayload,
  KasbonTerpaduResponse,
  OnloadingKasbonProdukPayload,
} from "../types/kasbonProduk.types";

const URL = "/kasbon-produk";
const KEY = ["kasbon-produk"];

export function useKasbonProduk() {
  return useQuery({
    queryKey: KEY,
    queryFn: () => api<KasbonProduk[]>(URL),
  });
}

export function useKasbonProdukDetail(id: number, enabled: boolean) {
  return useQuery({
    queryKey: [...KEY, "detail", id],
    queryFn: () => api<KasbonProduk>(`${URL}/${id}`),
    enabled: enabled && id > 0,
  });
}

export function useSaveKasbonProduk() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      ...payload
    }: KasbonProdukPayload & { id?: number }) =>
      api<KasbonProduk>(
        id ? `${URL}/${id}` : URL,
        {
          method: id ? "PATCH" : "POST",
          body: JSON.stringify(payload),
        },
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useDeleteKasbonProduk() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (id: number) =>
      api(`${URL}/${id}`, { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useCreateKasbonTerpadu() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (payload: KasbonTerpaduPayload) =>
      api<KasbonTerpaduResponse>("/kasbon/terpadu", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: KEY });
      qc.invalidateQueries({ queryKey: ["kasbon"] });
    },
  });
}

export function useApproveKasbonProduk() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (id: number) =>
      api<KasbonProduk>(`${URL}/${id}/approve`, {
        method: "PATCH",
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useOnloadingKasbonProduk() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      id_gudang,
    }: OnloadingKasbonProdukPayload & { id: number }) =>
      api<unknown>(`${URL}/${id}/onloading`, {
        method: "PATCH",
        body: JSON.stringify({ id_gudang }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: KEY });
      qc.invalidateQueries({ queryKey: ["produk-out"] });
      qc.invalidateQueries({ queryKey: ["plan"] });
    },
  });
}