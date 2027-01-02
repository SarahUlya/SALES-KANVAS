import { useState, useEffect, type FormEvent } from "react";
import { toast } from "sonner";
import { FormField } from "@/components/shared/form-field";
import { Modal } from "@/components/shared/modal";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { errorMessage } from "@/lib/errors";
import { formatRupiah } from "@/lib/format";
import { useSettleKasbonOperasional } from "../hooks/useKasbonOperasional";
import type { KasbonOperasional } from "../types/kasbonOperasional.types";

type Props = {
  kasbon: KasbonOperasional | null;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
};

export function KasbonOperasionalSettlementModal({
  kasbon,
  onOpenChange,
  onSuccess,
}: Props) {
  const settleMutation = useSettleKasbonOperasional();
  const [totalPengeluaran, setTotalPengeluaran] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const jumlahNum = kasbon ? Number(kasbon.jumlah) || 0 : 0;
  const isInputEmpty = totalPengeluaran.trim() === "";
  const numPengeluaran = Number(totalPengeluaran);
  const isValidNumber = !isInputEmpty && !isNaN(numPengeluaran) && numPengeluaran >= 0;
  const exceedsAmount = isValidNumber && numPengeluaran > jumlahNum;

  const sisaUang = isValidNumber && !exceedsAmount ? Math.max(0, jumlahNum - numPengeluaran) : null;

  useEffect(() => {
    if (kasbon) {
      setTotalPengeluaran("");
      setFormError(null);
    }
  }, [kasbon]);

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!kasbon) return;
    setFormError(null);

    if (isInputEmpty || !isValidNumber) {
      setFormError("Masukkan total pengeluaran yang valid dan tidak negatif.");
      return;
    }

    if (exceedsAmount) {
      setFormError("Total pengeluaran tidak boleh melebihi jumlah kasbon awal.");
      return;
    }

    settleMutation.mutate(
      {
        id: kasbon.id_kasbon_operasional,
        total_pengeluaran: numPengeluaran,
      },
      {
        onSuccess: () => {
          toast.success("Settlement kasbon operasional berhasil diproses");
          onOpenChange(false);
          onSuccess?.();
        },
        onError: (err) => {
          const msg = errorMessage(err);
          setFormError(msg);
          toast.error(msg);
        },
      },
    );
  };

  return (
    <Modal
      open={!!kasbon}
      onOpenChange={onOpenChange}
      title={`Settlement Kasbon Operasional${kasbon ? ` #${kasbon.id_kasbon_operasional}` : ""}`}
      className="sm:max-w-md"
    >
      <form onSubmit={handleSubmit} className="grid gap-4">
        {formError && (
          <div className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
            {formError}
          </div>
        )}

        <div className="rounded-lg border bg-muted/40 p-3 text-sm grid gap-1">
          <span className="text-muted-foreground">Jumlah Kasbon Awal</span>
          <span className="font-semibold text-base">{formatRupiah(jumlahNum)}</span>
        </div>

        <FormField label="Total Pengeluaran (Rp)" htmlFor="total_pengeluaran" required>
          <Input
            id="total_pengeluaran"
            type="number"
            min="0"
            step="1000"
            required
            placeholder="Contoh: 350000"
            value={totalPengeluaran}
            onChange={(e) => setTotalPengeluaran(e.target.value)}
          />
        </FormField>

        <div className="rounded-lg border bg-muted/40 p-3 text-sm grid gap-1">
          <span className="text-muted-foreground">Preview Sisa Uang Pengembalian</span>
          {isInputEmpty ? (
            <span className="text-muted-foreground italic text-xs">
              Masukkan total pengeluaran untuk melihat sisa uang
            </span>
          ) : exceedsAmount ? (
            <span className="text-destructive font-medium text-xs">
              Pengeluaran melebihi jumlah kasbon awal
            </span>
          ) : !isValidNumber ? (
            <span className="text-destructive font-medium text-xs">
              Masukkan angka pengeluaran yang valid
            </span>
          ) : (
            <span className="font-semibold text-base text-emerald-600">
              {formatRupiah(sisaUang)}
            </span>
          )}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={settleMutation.isPending}
          >
            Batal
          </Button>
          <Button type="submit" disabled={settleMutation.isPending || exceedsAmount || !isValidNumber}>
            {settleMutation.isPending ? "Memproses…" : "Proses Settlement"}
          </Button>
        </DialogFooter>
      </form>
    </Modal>
  );
}
