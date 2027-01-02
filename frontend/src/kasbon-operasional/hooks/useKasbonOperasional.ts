import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type {
  KasbonOperasional,
  KasbonOperasionalPayload,
  SettleKasbonOperasionalPayload,
} from "../types/kasbonOperasional.types";

const URL = "/kasbon";
const KEY = ["kasbon"];

export function useKasbonOperasional() {
  return useQuery({
    queryKey: KEY,
    queryFn: () => api<KasbonOperasional[]>(URL),
  });
}

export function useKasbonOperasionalDetail(id: number, enabled: boolean) {
  return useQuery({
    queryKey: [...KEY, "detail", id],
    queryFn: () => api<KasbonOperasional>(`${URL}/${id}`),
    enabled: enabled && id > 0,
  });
}

export function useSaveKasbonOperasional() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      ...payload
    }: KasbonOperasionalPayload & { id?: number }) =>
      api<KasbonOperasional>(
        id ? `${URL}/${id}` : URL,
        {
          method: id ? "PATCH" : "POST",
          body: JSON.stringify(payload),
        },
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useSettleKasbonOperasional() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: ({ id, total_pengeluaran }: SettleKasbonOperasionalPayload) =>
      api<KasbonOperasional>(`${URL}/${id}/settlement`, {
        method: "PATCH",
        body: JSON.stringify({ total_pengeluaran }),
      }),
    onSuccess: (_, variables) => {
      qc.invalidateQueries({ queryKey: KEY });
      qc.invalidateQueries({ queryKey: [...KEY, "detail", variables.id] });
    },
  });
}
