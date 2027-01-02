import { useState, useEffect } from "react";
import { toast } from "sonner";
import { FormField } from "@/components/shared/form-field";
import { Modal } from "@/components/shared/modal";
import { SelectInput } from "@/components/shared/select-input";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useProducts } from "@/master/product/hooks/useProduct";
import { useTipeHargaList } from "@/master/tipe-harga/hooks/useTipeHarga";
import { errorMessage } from "@/lib/errors";
import { fieldErrors, type FieldErrors } from "@/lib/form";
import {
  useCreateProdukHarga,
  useUpdateProdukHargaForProduct,
  useProdukHargaList,
} from "../hooks/useProdukHarga";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedProductId?: number | null;
};

export function ProdukHargaForm({
  open,
  onOpenChange,
  selectedProductId,
}: Props) {
  const create = useCreateProdukHarga();
  const updateForProduct = useUpdateProdukHargaForProduct();
  const { data = [] } = useProdukHargaList();

  const {
    data: products = [],
    isLoading: productsLoading,
    isError: productsError,
  } = useProducts();
  const {
    data: tipeHargas = [],
    isLoading: tipeHargasLoading,
    isError: tipeHargasError,
  } = useTipeHargaList();

  const [productId, setProductId] = useState<string>("");
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<FieldErrors>({});

  const optionsLoading = productsLoading || tipeHargasLoading;
  const optionsError = productsError || tipeHargasError;
  const isPending = create.isPending || updateForProduct.isPending;

  useEffect(() => {
    if (open) {
      if (selectedProductId) {
        setProductId(String(selectedProductId));
        const priceMap: Record<string, string> = {};
        data
          .filter((ph) => ph.id_produk === selectedProductId)
          .forEach((ph) => {
            priceMap[String(ph.id_tipe_harga)] = String(ph.harga);
          });
        setPrices(priceMap);
      } else {
        setProductId("");
        setPrices({});
      }
      setErrors({});
    }
  }, [open, selectedProductId, data]);

  const handleProductChange = (val: string) => {
    setProductId(val);
    const prodIdNum = Number(val);
    const priceMap: Record<string, string> = {};
    data
      .filter((ph) => ph.id_produk === prodIdNum)
      .forEach((ph) => {
        priceMap[String(ph.id_tipe_harga)] = String(ph.harga);
      });
    setPrices(priceMap);
  };

  const handlePriceChange = (idTipeHarga: number, val: string) => {
    setPrices((prev) => ({
      ...prev,
      [idTipeHarga]: val,
    }));
  };

  const handleOpenChange = (isOpen: boolean) => {
    if (!isOpen) {
      setErrors({});
      setProductId("");
      setPrices({});
    }
    onOpenChange(isOpen);
  };

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});

    const id_produk = Number(productId);
    if (!Number.isInteger(id_produk) || id_produk <= 0) {
      setErrors({ id_produk: "Pilih produk yang valid." });
      return;
    }

    // Validasi tipe harga aktif wajib diisi
    const daftar_harga: Array<{ id_tipe_harga: number; harga: number }> = [];
    for (const tipe of tipeHargas) {
      const val = prices[tipe.id_tipe_harga];
      if (tipe.is_active) {
        if (val === undefined || val.trim() === "" || Number(val) <= 0) {
          toast.error(`Harga untuk Tipe Harga aktif "${tipe.nama_tipe}" wajib diisi.`);
          return;
        }
      }
      if (val !== undefined && val.trim() !== "") {
        const numVal = Number(val);
        if (!Number.isFinite(numVal) || numVal <= 0) {
          toast.error(`Harga untuk "${tipe.nama_tipe}" harus bernilai lebih dari 0.`);
          return;
        }
        daftar_harga.push({
          id_tipe_harga: tipe.id_tipe_harga,
          harga: numVal,
        });
      }
    }

    if (daftar_harga.length === 0) {
      toast.error("Minimal isi satu harga produk.");
      return;
    }

    const isEdit = !!selectedProductId;
    const callbacks = {
      onSuccess: () => {
        toast.success(
          isEdit ? "Harga produk diperbarui" : "Harga produk ditambahkan",
        );
        handleOpenChange(false);
      },
      onError: (error: Error) => {
        setErrors(fieldErrors(error));
        toast.error(errorMessage(error));
      },
    };

    if (isEdit) {
      updateForProduct.mutate({ id_produk, daftar_harga }, callbacks);
    } else {
      create.mutate({ id_produk, daftar_harga }, callbacks);
    }
  }

  return (
    <Modal
      open={open}
      onOpenChange={handleOpenChange}
      title={selectedProductId ? "Ubah Harga Produk (Matriks)" : "Tambah Harga Produk (Matriks)"}
      className="sm:max-w-2xl"
    >
      <form onSubmit={onSubmit} className="grid gap-5">
        <FormField
          label="Produk"
          htmlFor="id_produk"
          required
          error={errors.id_produk}
        >
          <SelectInput
            id="id_produk"
            name="id_produk"
            value={productId}
            onValueChange={handleProductChange}
            required
            disabled={optionsLoading || optionsError || !!selectedProductId}
            placeholder={
              productsError
                ? "Gagal memuat produk"
                : productsLoading
                  ? "Memuat produk…"
                  : "Pilih produk…"
            }
            options={products.map((product) => ({
              value: String(product.id_produk),
              label: product.nama_produk,
            }))}
            aria-invalid={!!errors.id_produk}
          />
        </FormField>

        <div className="grid gap-3">
          <label className="text-sm font-medium">Daftar Harga per Tipe Harga</label>
          {tipeHargas.length === 0 ? (
            <p className="text-sm text-muted-foreground">Belum ada Tipe Harga yang tersedia.</p>
          ) : (
            <div className="grid gap-3 rounded-lg border p-4">
              {tipeHargas.map((tipe) => {
                const isActive = tipe.is_active;
                return (
                  <div
                    key={tipe.id_tipe_harga}
                    className={`grid gap-2 rounded-md border p-3 sm:grid-cols-[1fr_8rem] sm:items-center ${
                      !isActive ? "opacity-70 bg-muted/20" : ""
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{tipe.nama_tipe}</span>
                      <Badge variant={isActive ? "default" : "outline"}>
                        {isActive ? "Aktif" : "Nonaktif"}
                      </Badge>
                    </div>
                    <div>
                      <Input
                        type="number"
                        min="0"
                        step="any"
                        required={isActive}
                        placeholder={isActive ? "Harga wajib" : "Opsional (Persiapan)"}
                        value={prices[tipe.id_tipe_harga] ?? ""}
                        onChange={(e) =>
                          handlePriceChange(tipe.id_tipe_harga, e.target.value)
                        }
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {optionsError && (
          <p className="text-sm text-destructive">
            Gagal memuat pilihan produk atau tipe harga. Coba muat ulang halaman.
          </p>
        )}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={isPending}
          >
            Batal
          </Button>
          <Button type="submit" disabled={isPending || optionsLoading || optionsError || !productId}>
            {isPending ? "Menyimpan…" : "Simpan Harga"}
          </Button>
        </DialogFooter>
      </form>
    </Modal>
  );
}
