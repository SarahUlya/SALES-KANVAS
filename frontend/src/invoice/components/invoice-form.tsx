import { useState, type SubmitEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { FormField } from "@/components/shared/form-field";
import { Modal } from "@/components/shared/modal";
import { SelectInput } from "@/components/shared/select-input";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useProdukHargaList } from "@/produk-harga/hooks/useProdukHarga";
import { errorMessage } from "@/lib/errors";
import { fieldErrors, type FieldErrors } from "@/lib/form";
import { formatDate } from "@/lib/format";
import {
  useCreateInvoice,
  useRencanaInvoiceOptions,
  useStokSalesForPlan,
} from "../hooks/useInvoice";
import type {
  DetailInvoicePayload,
  InvoicePayload,
} from "../types/invoice.types";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

type DetailRow = {
  key: number;
  id_produk: string;
  id_batch: string;
  qty: string;
};

const todayStr = () => new Date().toLocaleDateString("en-CA");

const newDetail = (): DetailRow => ({
  key: Date.now() + Math.random(),
  id_produk: "",
  id_batch: "",
  qty: "1",
});

const invoiceMoney = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 2,
});

function money(value: number | string | null | undefined) {
  if (value == null || value === "" || !Number.isFinite(Number(value))) {
    return "Rp 0";
  }
  return invoiceMoney.format(Number(value));
}

export function InvoiceForm({ open, onOpenChange }: Props) {
  const create = useCreateInvoice();
  const {
    data: plansData,
    isLoading: plansLoading,
    isError: plansError,
  } = useRencanaInvoiceOptions();
  const { data: produkHargaList = [] } = useProdukHargaList();

  const [selectedPlanId, setSelectedPlanId] = useState("");
  const [selectedOutletId, setSelectedOutletId] = useState("");
  const [tanggal, setTanggal] = useState(todayStr());
  const [status, setStatus] = useState<"TUNAI" | "KREDIT">("TUNAI");

  const selectedPlan = (plansData?.items ?? []).find(
    (p) => String(p.id_rencana) === selectedPlanId,
  );
  const planOutlets =
    selectedPlan?.detailRencana
      ?.map((d) => d.outlet)
      .filter((o): o is NonNullable<typeof o> => o !== null) ?? [];

  const selectedOutlet = planOutlets.find(
    (o) => String(o.id_outlet) === selectedOutletId,
  );
  const outletTipeHargaId = selectedOutlet?.id_tipe_harga;

  const {
    data: stokSalesData,
    isLoading: stokSalesLoading,
    isError: stokSalesError,
  } = useStokSalesForPlan(Number(selectedPlanId));

  const stokSalesItems = stokSalesData?.items ?? [];

  // Map produk unik dari stok sales (stok > 0)
  const availableProductsMap = new Map<
    number,
    { id_produk: number; nama_produk: string }
  >();
  stokSalesItems.forEach((item) => {
    if (item.stok > 0 && item.batch?.produk) {
      availableProductsMap.set(item.batch.produk.id_produk, {
        id_produk: item.batch.produk.id_produk,
        nama_produk: item.batch.produk.nama_produk,
      });
    }
  });
  const productOptions = Array.from(availableProductsMap.values()).map((p) => ({
    value: String(p.id_produk),
    label: p.nama_produk,
  }));

  const [details, setDetails] = useState<DetailRow[]>([newDetail()]);
  const [errors, setErrors] = useState<FieldErrors>({});

  const optionsLoading = plansLoading;
  const optionsError = plansError;
  const savePending = create.isPending;

  const handleOpenChange = (isOpen: boolean) => {
    if (!isOpen) {
      setErrors({});
      setDetails([newDetail()]);
      setSelectedPlanId("");
      setSelectedOutletId("");
      setTanggal(todayStr());
      setStatus("TUNAI");
    }
    onOpenChange(isOpen);
  };

  const updateDetail = (
    key: number,
    field: "id_produk" | "id_batch" | "qty",
    value: string,
  ) => {
    setDetails((current) =>
      current.map((detail) => {
        if (detail.key !== key) return detail;
        if (field === "id_produk") {
          return { ...detail, id_produk: value, id_batch: "", qty: "1" };
        }
        return { ...detail, [field]: value };
      }),
    );
  };

  const totalInvoice = details.reduce((sum, detail) => {
    if (!detail.id_produk || !outletTipeHargaId) return sum;
    const ph = produkHargaList.find(
      (p) =>
        p.id_produk === Number(detail.id_produk) &&
        p.id_tipe_harga === outletTipeHargaId,
    );
    const price = ph ? Number(ph.harga) : 0;
    const q = Number(detail.qty) || 0;
    return sum + price * q;
  }, 0);

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});

    const id_outlet = Number(selectedOutletId);
    const id_rencana = Number(selectedPlanId);

    if (!Number.isInteger(id_rencana) || id_rencana <= 0) {
      setErrors({ id_rencana: "Pilih rencana kanvas (status KOMPLIT)." });
      return;
    }
    if (!Number.isInteger(id_outlet) || id_outlet <= 0) {
      setErrors({ id_outlet: "Pilih outlet yang valid." });
      return;
    }
    if (!tanggal || !status) {
      toast.error("Tanggal dan status wajib diisi.");
      return;
    }

    // Validasi ketersediaan harga untuk semua produk terpilih
    if (outletTipeHargaId) {
      for (const detail of details) {
        if (!detail.id_produk) continue;
        const ph = produkHargaList.find(
          (p) =>
            p.id_produk === Number(detail.id_produk) &&
            p.id_tipe_harga === outletTipeHargaId,
        );
        if (!ph) {
          toast.error("Harga produk tidak tersedia untuk Tipe Harga Outlet ini.");
          return;
        }
      }
    }

    const detailInvoice: DetailInvoicePayload[] = details.map((detail) => ({
      id_produk: Number(detail.id_produk),
      id_batch: Number(detail.id_batch),
      qty: Number(detail.qty),
    }));

    if (
      detailInvoice.some(
        ({ id_produk, id_batch, qty }) =>
          !Number.isInteger(id_produk) ||
          id_produk <= 0 ||
          !Number.isInteger(id_batch) ||
          id_batch <= 0 ||
          !Number.isInteger(qty) ||
          qty <= 0,
      )
    ) {
      toast.error("Isi produk, batch, dan kuantitas positif.");
      return;
    }

    // Validasi stok sales per batch
    for (const d of detailInvoice) {
      const stokItem = stokSalesItems.find(
        (item) => item.id_batch === d.id_batch,
      );
      if (!stokItem) {
        toast.error(`Batch #${d.id_batch} tidak ditemukan di stok Sales Plan terpilih.`);
        return;
      }
      if (d.qty > stokItem.stok) {
        toast.error(
          `Kuantitas batch ${stokItem.batch?.kode_batch ?? d.id_batch} (${d.qty}) melebihi stok Sales yang tersedia (${stokItem.stok}).`,
        );
        return;
      }
    }

    const payload: InvoicePayload = {
      id_outlet,
      id_rencana,
      tanggal,
      status,
      detailInvoice,
    };

    create.mutate(payload, {
      onSuccess: () => {
        toast.success("Invoice berhasil dibuat");
        handleOpenChange(false);
      },
      onError: (error: Error) => {
        setErrors(fieldErrors(error));
        toast.error(errorMessage(error));
      },
    });
  }

  return (
    <Modal
      open={open}
      onOpenChange={handleOpenChange}
      title="Tambah Invoice Penjualan"
      className="sm:max-w-4xl"
    >
      <form onSubmit={onSubmit} className="grid gap-4">
        <FormField
          label="Rencana Kanvas (KOMPLIT)"
          htmlFor="id_rencana"
          required
          error={errors.id_rencana}
        >
          <SelectInput
            id="id_rencana"
            name="id_rencana"
            value={selectedPlanId}
            onValueChange={(val) => {
              setSelectedPlanId(val);
              setSelectedOutletId(""); // Reset outlet saat plan berganti
              setDetails([newDetail()]);
            }}
            required
            disabled={optionsLoading || optionsError}
            placeholder={
              optionsLoading
                ? "Memuat rencana…"
                : optionsError
                  ? "Gagal memuat rencana"
                  : "Pilih rencana (KOMPLIT)…"
            }
            options={(plansData?.items ?? []).map((plan) => ({
              value: String(plan.id_rencana),
              label: `#${plan.id_rencana} — ${formatDate(plan.tanggal)} (${plan.status})`,
            }))}
            aria-invalid={!!errors.id_rencana}
          />
        </FormField>

        <FormField label="Outlet" htmlFor="id_outlet" required error={errors.id_outlet}>
          <SelectInput
            id="id_outlet"
            name="id_outlet"
            value={selectedOutletId}
            onValueChange={setSelectedOutletId}
            required
            disabled={!selectedPlanId || planOutlets.length === 0}
            placeholder={
              !selectedPlanId
                ? "Pilih rencana kanvas terlebih dahulu…"
                : planOutlets.length === 0
                  ? "Tidak ada outlet pada rencana ini"
                  : "Pilih outlet…"
            }
            options={planOutlets.map((outlet) => ({
              value: String(outlet.id_outlet),
              label: outlet.nama_outlet,
            }))}
            aria-invalid={!!errors.id_outlet}
          />
        </FormField>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Tanggal" htmlFor="tanggal" required error={errors.tanggal}>
            <Input
              id="tanggal"
              name="tanggal"
              type="date"
              required
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              aria-invalid={!!errors.tanggal}
            />
          </FormField>

          <FormField label="Status Transaksi" htmlFor="status" required error={errors.status}>
            <SelectInput
              id="status"
              name="status"
              value={status}
              onValueChange={(val) => setStatus(val as "TUNAI" | "KREDIT")}
              required
              options={[
                { value: "TUNAI", label: "TUNAI" },
                { value: "KREDIT", label: "KREDIT" },
              ]}
              aria-invalid={!!errors.status}
            />
          </FormField>
        </div>

        <div className="grid gap-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium">Detail Produk & Batch</h3>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setDetails((curr) => [...curr, newDetail()])}
              disabled={!selectedPlanId}
            >
              <Plus className="h-4 w-4" /> Tambah Baris
            </Button>
          </div>

          {!selectedPlanId && (
            <p className="text-xs text-muted-foreground">
              Pilih Rencana Kanvas terlebih dahulu untuk memuat produk dari Stok Sales.
            </p>
          )}

          <div className="grid gap-3">
            {details.map((detail) => {
              // Filter batch untuk produk yang dipilih dan stok > 0
              const batchOptions = stokSalesItems
                .filter(
                  (item) =>
                    item.stok > 0 &&
                    item.batch?.produk &&
                    String(item.batch.produk.id_produk) === detail.id_produk,
                )
                .map((item) => ({
                  value: String(item.id_batch),
                  label: `${item.batch.kode_batch} (Exp: ${formatDate(item.batch.expired_date)} | Stok: ${item.stok})`,
                }));

              const currentStokItem = stokSalesItems.find(
                (item) => String(item.id_batch) === detail.id_batch,
              );
              const maxQty = currentStokItem?.stok ?? 1;

              const selectedProdukHarga = produkHargaList.find(
                (ph) =>
                  ph.id_produk === Number(detail.id_produk) &&
                  ph.id_tipe_harga === outletTipeHargaId,
              );
              const unitPrice = selectedProdukHarga
                ? Number(selectedProdukHarga.harga)
                : 0;
              const qtyNum = Number(detail.qty) || 0;
              const subtotal = unitPrice * qtyNum;
              const isPriceMissing = Boolean(
                detail.id_produk && outletTipeHargaId && !selectedProdukHarga,
              );

              return (
                <div
                  key={detail.key}
                  className="grid grid-cols-1 gap-3 rounded-lg border p-3 sm:grid-cols-12 sm:items-center"
                >
                  <div className="sm:col-span-4">
                    <SelectInput
                      value={detail.id_produk}
                      onValueChange={(val) =>
                        updateDetail(detail.key, "id_produk", val)
                      }
                      disabled={
                        stokSalesLoading || stokSalesError || !selectedPlanId
                      }
                      placeholder={
                        stokSalesLoading ? "Memuat stok…" : "Pilih produk…"
                      }
                      options={productOptions}
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <SelectInput
                      value={detail.id_batch}
                      onValueChange={(val) =>
                        updateDetail(detail.key, "id_batch", val)
                      }
                      disabled={!detail.id_produk || batchOptions.length === 0}
                      placeholder={
                        !detail.id_produk
                          ? "Pilih produk dulu…"
                          : batchOptions.length === 0
                            ? "Stok batch habis"
                            : "Pilih batch…"
                      }
                      options={batchOptions}
                    />
                  </div>

                  <div className="sm:col-span-1">
                    <Input
                      type="number"
                      min="1"
                      max={maxQty}
                      value={detail.qty}
                      onChange={(e) =>
                        updateDetail(detail.key, "qty", e.target.value)
                      }
                      disabled={!detail.id_batch}
                      placeholder="Qty"
                    />
                  </div>

                  <div className="sm:col-span-2 text-right">
                    <div className="text-xs text-muted-foreground">Harga</div>
                    <div className="text-sm font-medium">
                      {outletTipeHargaId && detail.id_produk
                        ? isPriceMissing
                          ? <span className="text-destructive text-xs">Tidak ada harga</span>
                          : money(unitPrice)
                        : "-"}
                    </div>
                  </div>

                  <div className="sm:col-span-1 text-right">
                    <div className="text-xs text-muted-foreground">Subtotal</div>
                    <div className="text-sm font-semibold">
                      {outletTipeHargaId && detail.id_produk && !isPriceMissing
                        ? money(subtotal)
                        : "-"}
                    </div>
                  </div>

                  <div className="flex justify-end sm:col-span-1">
                    {details.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() =>
                          setDetails((curr) =>
                            curr.filter((d) => d.key !== detail.key),
                          )
                        }
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {selectedOutletId && (
            <div className="flex justify-end pt-2">
              <div className="rounded-lg bg-muted p-3 text-right">
                <span className="text-sm text-muted-foreground mr-3">Total Invoice:</span>
                <span className="text-lg font-bold">{money(totalInvoice)}</span>
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="mt-4">
          <Button
            type="button"
            variant="outline"
            onClick={() => handleOpenChange(false)}
          >
            Batal
          </Button>
          <Button type="submit" disabled={savePending}>
            {savePending ? "Menyimpan…" : "Simpan Invoice"}
          </Button>
        </DialogFooter>
      </form>
    </Modal>
  );
}
