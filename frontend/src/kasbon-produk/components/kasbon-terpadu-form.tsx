import { useState, type FormEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { FormField } from "@/components/shared/form-field";
import { Modal } from "@/components/shared/modal";
import { SelectInput } from "@/components/shared/select-input";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { errorMessage } from "@/lib/errors";
import { toDateInput } from "@/lib/format";
import { useProducts } from "@/master/product/hooks/useProduct";
import type { Plan } from "@/plan/types/plan.types";
import { useCreateKasbonTerpadu } from "../hooks/useKasbonProduk";
import type { KasbonTerpaduPayload } from "../types/kasbonProduk.types";

type Props = {
  plan: Plan | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
};

type DetailRow = {
  id: number;
  id_produk: string;
  qty: string;
};

const todayStr = () => new Date().toLocaleDateString("en-CA");
const newDetailRow = (): DetailRow => ({
  id: Date.now() + Math.random(),
  id_produk: "",
  qty: "1",
});

export function KasbonTerpaduForm({
  plan,
  open,
  onOpenChange,
  onSuccess,
}: Props) {
  const createTerpadu = useCreateKasbonTerpadu();
  const {
    data: products = [],
    isLoading: productsLoading,
    isError: productsError,
  } = useProducts();

  // Karyawan anggota Plan
  const planMembers = plan?.anggota ?? [];
  const employeeOptions = planMembers.map((m) => ({
    value: String(m.id_karyawan),
    label: m.karyawan?.nama
      ? `${m.karyawan.nama}${m.is_primary ? " (Primary)" : ""}`
      : `Karyawan #${m.id_karyawan}`,
  }));

  if (employeeOptions.length === 0 && plan?.id_karyawan) {
    employeeOptions.push({
      value: String(plan.id_karyawan),
      label: plan.karyawan?.nama ?? `Karyawan #${plan.id_karyawan}`,
    });
  }

  const defaultDate = toDateInput(plan?.tanggal) || todayStr();

  const [produkKaryawanId, setProdukKaryawanId] = useState("");
  const [produkTanggal, setProdukTanggal] = useState(defaultDate);
  const [produkKeterangan, setProdukKeterangan] = useState("");
  const [details, setDetails] = useState<DetailRow[]>([newDetailRow()]);

  const [operasionalKaryawanId, setOperasionalKaryawanId] = useState("");
  const [operasionalTanggal, setOperasionalTanggal] = useState(defaultDate);
  const [operasionalJumlah, setOperasionalJumlah] = useState("");
  const [operasionalKeterangan, setOperasionalKeterangan] = useState("");

  const [formError, setFormError] = useState<string | null>(null);

  const handleOpenChange = (isOpen: boolean) => {
    if (!isOpen) {
      setFormError(null);
      setDetails([newDetailRow()]);
      setProdukKeterangan("");
      setOperasionalJumlah("");
      setOperasionalKeterangan("");
    } else {
      const initId =
        String(
          planMembers.find((m) => m.is_primary)?.id_karyawan ??
            plan?.id_karyawan ??
            employeeOptions[0]?.value ??
            "",
        );
      setProdukKaryawanId(initId);
      setOperasionalKaryawanId(initId);
      const initDate = toDateInput(plan?.tanggal) || todayStr();
      setProdukTanggal(initDate);
      setOperasionalTanggal(initDate);
    }
    onOpenChange(isOpen);
  };

  const updateDetailRow = (
    id: number,
    field: "id_produk" | "qty",
    value: string,
  ) => {
    setDetails((rows) =>
      rows.map((row) => (row.id === id ? { ...row, [field]: value } : row)),
    );
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!plan) return;
    setFormError(null);

    const idProdukKaryawan = Number(produkKaryawanId);
    const idOperasionalKaryawan = Number(operasionalKaryawanId);

    if (!idProdukKaryawan || idProdukKaryawan <= 0) {
      setFormError("Pilih karyawan untuk Kasbon Produk.");
      return;
    }
    if (!idOperasionalKaryawan || idOperasionalKaryawan <= 0) {
      setFormError("Pilih karyawan untuk Kasbon Operasional.");
      return;
    }

    const detailKasbonProduk = details.map((row) => ({
      id_produk: Number(row.id_produk),
      qty: Number(row.qty),
    }));

    if (
      detailKasbonProduk.length === 0 ||
      detailKasbonProduk.some(
        (d) =>
          !Number.isInteger(d.id_produk) ||
          d.id_produk <= 0 ||
          !Number.isInteger(d.qty) ||
          d.qty <= 0,
      )
    ) {
      setFormError(
        "Lengkapi rincian produk (pilih produk dan masukkan kuantitas positif).",
      );
      return;
    }

    const jumlahOperasional = Number(operasionalJumlah);
    if (!Number.isFinite(jumlahOperasional) || jumlahOperasional < 0) {
      setFormError("Masukkan jumlah Kasbon Operasional yang valid.");
      return;
    }

    const payload: KasbonTerpaduPayload = {
      id_rencana: plan.id_rencana,
      kasbonProduk: {
        id_karyawan: idProdukKaryawan,
        tanggal: produkTanggal,
        ...(produkKeterangan.trim()
          ? { keterangan: produkKeterangan.trim() }
          : {}),
        detailKasbonProduk,
      },
      kasbonOperasional: {
        id_karyawan: idOperasionalKaryawan,
        tanggal: operasionalTanggal,
        jumlah: jumlahOperasional,
        ...(operasionalKeterangan.trim()
          ? { keterangan: operasionalKeterangan.trim() }
          : {}),
      },
    };

    createTerpadu.mutate(payload, {
      onSuccess: () => {
        toast.success("Kasbon Terpadu (Produk & Operasional) berhasil dibuat");
        handleOpenChange(false);
        onSuccess?.();
      },
      onError: (err) => {
        setFormError(errorMessage(err));
        toast.error(errorMessage(err));
      },
    });
  };

  return (
    <Modal
      open={open}
      onOpenChange={handleOpenChange}
      title={`Buat Kasbon Terpadu — Plan #${plan?.id_rencana ?? ""}`}
      className="sm:max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="grid gap-6">
        {formError && (
          <div className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
            {formError}
          </div>
        )}

        {/* Section Kasbon Produk */}
        <section className="grid gap-4 rounded-lg border p-4">
          <h3 className="font-semibold text-base">1. Kasbon Produk (Bon Barang)</h3>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Karyawan Penerima" htmlFor="produk_karyawan" required>
              <SelectInput
                id="produk_karyawan"
                value={produkKaryawanId}
                onValueChange={setProdukKaryawanId}
                required
                options={employeeOptions}
                placeholder="Pilih karyawan anggota Plan…"
              />
            </FormField>

            <FormField label="Tanggal" htmlFor="produk_tanggal" required>
              <Input
                id="produk_tanggal"
                type="date"
                required
                value={produkTanggal}
                onChange={(e) => setProdukTanggal(e.target.value)}
              />
            </FormField>
          </div>

          <FormField label="Keterangan Kasbon Produk" htmlFor="produk_keterangan">
            <Input
              id="produk_keterangan"
              placeholder="Catatan kasbon produk (opsional)"
              maxLength={255}
              value={produkKeterangan}
              onChange={(e) => setProdukKeterangan(e.target.value)}
            />
          </FormField>

          <fieldset className="grid gap-3 pt-2">
            <legend className="text-sm font-medium">Rincian Produk</legend>
            {details.map((row, idx) => (
              <div
                key={row.id}
                className="grid gap-2 rounded-md border p-3 sm:grid-cols-[1fr_7rem_auto] sm:items-end"
              >
                <FormField label={`Produk ${idx + 1}`} htmlFor={`prod-${row.id}`} required>
                  <SelectInput
                    id={`prod-${row.id}`}
                    value={row.id_produk}
                    onValueChange={(val) =>
                      updateDetailRow(row.id, "id_produk", val)
                    }
                    required
                    disabled={productsLoading || productsError}
                    placeholder={
                      productsError
                        ? "Gagal memuat produk"
                        : productsLoading
                          ? "Memuat produk…"
                          : "Pilih produk…"
                    }
                    options={products.map((p) => ({
                      value: String(p.id_produk),
                      label: p.nama_produk,
                    }))}
                  />
                </FormField>
                <FormField label="Qty" htmlFor={`qty-${row.id}`} required>
                  <Input
                    id={`qty-${row.id}`}
                    type="number"
                    min={1}
                    step={1}
                    required
                    value={row.qty}
                    onChange={(e) =>
                      updateDetailRow(row.id, "qty", e.target.value)
                    }
                  />
                </FormField>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label="Hapus produk"
                  disabled={details.length === 1}
                  onClick={() =>
                    setDetails((rows) => rows.filter((r) => r.id !== row.id))
                  }
                >
                  <Trash2 />
                </Button>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              className="w-fit"
              onClick={() => setDetails((rows) => [...rows, newDetailRow()])}
            >
              <Plus /> Tambah Produk
            </Button>
          </fieldset>
        </section>

        {/* Section Kasbon Operasional */}
        <section className="grid gap-4 rounded-lg border p-4">
          <h3 className="font-semibold text-base">2. Kasbon Operasional</h3>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Karyawan Penerima" htmlFor="operasional_karyawan" required>
              <SelectInput
                id="operasional_karyawan"
                value={operasionalKaryawanId}
                onValueChange={setOperasionalKaryawanId}
                required
                options={employeeOptions}
                placeholder="Pilih karyawan anggota Plan…"
              />
            </FormField>

            <FormField label="Tanggal" htmlFor="operasional_tanggal" required>
              <Input
                id="operasional_tanggal"
                type="date"
                required
                value={operasionalTanggal}
                onChange={(e) => setOperasionalTanggal(e.target.value)}
              />
            </FormField>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Jumlah Kasbon (Rp)" htmlFor="operasional_jumlah" required>
              <Input
                id="operasional_jumlah"
                type="number"
                min="0"
                step="1000"
                required
                placeholder="Contoh: 150000"
                value={operasionalJumlah}
                onChange={(e) => setOperasionalJumlah(e.target.value)}
              />
            </FormField>

            <FormField label="Keterangan Operasional" htmlFor="operasional_keterangan">
              <Input
                id="operasional_keterangan"
                placeholder="Catatan operasional (opsional)"
                maxLength={255}
                value={operasionalKeterangan}
                onChange={(e) => setOperasionalKeterangan(e.target.value)}
              />
            </FormField>
          </div>
        </section>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={createTerpadu.isPending}
          >
            Batal
          </Button>
          <Button
            type="submit"
            disabled={createTerpadu.isPending || productsLoading || productsError}
          >
            {createTerpadu.isPending ? "Menyimpan…" : "Simpan Kasbon Terpadu"}
          </Button>
        </DialogFooter>
      </form>
    </Modal>
  );
}
