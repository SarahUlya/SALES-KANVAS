import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type {
  Outlet,
  OutletCreatePayload,
  OutletUpdatePayload,
} from "../types/outlet.types";

const URL = "/master/outlet";
const KEY = ["master", "outlet"];

export function useOutlets() {
  return useQuery({
    queryKey: KEY,
    queryFn: () => api<Outlet[]>(URL),
  });
}

export function useSaveOutlet() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (
      variables:
        | OutletCreatePayload
        | (OutletUpdatePayload & { id_outlet: number }),
    ) => {
      if ("id_outlet" in variables) {
        const { id_outlet, ...payload } = variables;
        return api<Outlet>(`${URL}/${id_outlet}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      }

      return api<Outlet>(URL, {
        method: "POST",
        body: JSON.stringify(variables),
      });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useDeleteOutlet() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => api(`${URL}/${id}`, { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}
