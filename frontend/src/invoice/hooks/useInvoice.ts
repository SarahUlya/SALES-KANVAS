import { useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type {
  Invoice,
  InvoiceList,
  InvoicePayload,
  RencanaKanvasList,
  StokSalesList,
} from "../types/invoice.types";

const URL = "/invoice";
const KEY = ["invoice"];

export function useInvoiceList() {
  return useQuery({
    queryKey: KEY,
    queryFn: async () => {
      const res = await api<InvoiceList | Invoice[]>(URL);
      return Array.isArray(res) ? res : (res.items ?? []);
    },
  });
}

export function useInvoiceDetail(id: number, enabled: boolean) {
  return useQuery({
    queryKey: [...KEY, "detail", id],
    queryFn: () => api<Invoice>(`${URL}/${id}`),
    enabled: enabled && id > 0,
  });
}

export function useRencanaInvoiceOptions() {
  return useQuery({
    queryKey: ["plan", "invoice-options"],
    queryFn: () =>
      api<RencanaKanvasList>("/plan?status=KOMPLIT&page=1&limit=100&sortOrder=desc"),
  });
}

export function useStokSalesForPlan(id_rencana: number) {
  return useQuery({
    queryKey: ["stok-sales", "plan", id_rencana],
    queryFn: () =>
      api<StokSalesList>(
        `/stok-sales?id_rencana=${id_rencana}&kondisi=NORMAL&limit=100`,
      ),
    enabled: id_rencana > 0,
  });
}

export function useCreateInvoice() {
  const qc = useQueryClient();
  const pendingRequest = useRef<{ fingerprint: string; key: string } | null>(
    null,
  );

  return useMutation({
    mutationFn: (payload: InvoicePayload) => {
      const fingerprint = JSON.stringify(payload);
      let key =
        pendingRequest.current?.fingerprint === fingerprint
          ? pendingRequest.current.key
          : null;
      if (!key) {
        key = crypto.randomUUID();
        pendingRequest.current = {
          fingerprint,
          key,
        };
      }

      return api<Invoice>(URL, {
        method: "POST",
        headers: { "Idempotency-Key": key },
        body: JSON.stringify(payload),
      });
    },
    onSuccess: async (_invoice, payload) => {
      await qc.invalidateQueries({ queryKey: KEY });
      await qc.invalidateQueries({ queryKey: ["stok-sales"] });
      if (pendingRequest.current?.fingerprint === JSON.stringify(payload)) {
        pendingRequest.current = null;
      }
    },
  });
}
