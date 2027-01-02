import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { FormField } from "@/components/shared/form-field";
import { Modal } from "@/components/shared/modal";
import { SelectInput } from "@/components/shared/select-input";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { errorMessage } from "@/lib/errors";
import { useGudangList } from "@/master/gudang/hooks/useGudang";
import { useOnloadingKasbonProduk } from "../hooks/useKasbonProduk";
import type { KasbonProduk } from "../types/kasbonProduk.types";

type Props = {
  kasbon: KasbonProduk | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
};

export function KasbonProdukOnloadingModal({
  kasbon,
  open,
  onOpenChange,
  onSuccess,
}: Props) {
  const onloadingMutation = useOnloadingKasbonProduk();
  const {
    data: gudangs = [],
    isLoading: gudangLoading,
    isError: gudangError,
  } = useGudangList();

  const [selectedGudang, setSelectedGudang] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  const handleOpenChange = (isOpen: boolean) => {
    if (!isOpen) {
      setSelectedGudang("");
      setError(null);
    }
    onOpenChange(isOpen);
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!kasbon) return;

    setError(null);
    const idGudangNum = Number(selectedGudang);
    if (!Number.isInteger(idGudangNum) || idGudangNum <= 0) {
      setError("Pilih gudang pengeluaran barang.");
      return;
    }

    onloadingMutation.mutate(
      {
        id: kasbon.id_kasbon_produk,
        id_gudang: idGudangNum,
      },
      {
        onSuccess: () => {
          toast.success("Kasbon produk berhasil di-onloading");
          handleOpenChange(false);
          onSuccess?.();
        },
        onError: (err) => {
          toast.error(errorMessage(err));
        },
      },
    );
  };

  return (
    <Modal
      open={open}
      onOpenChange={handleOpenChange}
      title={`Onloading Kasbon Produk${kasbon ? ` #${kasbon.id_kasbon_produk}` : ""}`}
      className="sm:max-w-md"
    >
      <form onSubmit={handleSubmit} className="grid gap-4">
        <p className="text-sm text-muted-foreground">
          Pilih gudang sumber pengeluaran barang untuk memproses status Onloading.
        </p>

        <FormField
          label="Gudang"
          htmlFor="id_gudang"
          required
          error={error ?? undefined}
        >
          <SelectInput
            id="id_gudang"
            name="id_gudang"
            value={selectedGudang}
            onValueChange={(val) => {
              setSelectedGudang(val);
              if (error) setError(null);
            }}
            required
            disabled={gudangLoading || gudangError || onloadingMutation.isPending}
            placeholder={
              gudangError
                ? "Gagal memuat daftar gudang"
                : gudangLoading
                  ? "Memuat gudang…"
                  : "Pilih gudang…"
            }
            options={gudangs.map((gudang) => ({
              value: String(gudang.id_gudang),
              label: gudang.nama_gudang,
            }))}
            aria-invalid={!!error}
          />
        </FormField>

        {gudangError && (
          <p className="text-sm text-destructive">
            Gagal memuat pilihan gudang. Coba muat ulang halaman.
          </p>
        )}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={onloadingMutation.isPending}
          >
            Batal
          </Button>
          <Button
            type="submit"
            disabled={
              onloadingMutation.isPending ||
              gudangLoading ||
              gudangError ||
              !selectedGudang
            }
          >
            {onloadingMutation.isPending ? "Memproses…" : "Proses Onloading"}
          </Button>
        </DialogFooter>
      </form>
    </Modal>
  );
}
