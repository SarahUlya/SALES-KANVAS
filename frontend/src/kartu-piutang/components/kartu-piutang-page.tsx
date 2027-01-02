import { useState, type SubmitEvent } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { Plus, RefreshCw, CreditCard } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { usePermission } from "@/auth/hooks/usePermission";
import { DataTable } from "@/components/shared/data-table";
import { FormField } from "@/components/shared/form-field";
import { Modal } from "@/components/shared/modal";
import { RowActions } from "@/components/shared/row-actions";
import { SearchInput } from "@/components/shared/search-input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SelectInput } from "@/components/shared/select-input";
import { errorMessage } from "@/lib/errors";
import { fieldErrors, type FieldErrors } from "@/lib/form";
import { formatDate } from "@/lib/format";
import { useCreatePembayaranInvoice } from "@/pembayaran-invoice/hooks/usePembayaranInvoice";
import {
  useKartuPiutangSummary,
} from "../hooks/useKartuPiutang";
import type { KartuPiutangSummary } from "../types/kartuPiutang.types";
import { KartuPiutangForm } from "./kartu-piutang-form";

const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 2,
});

function formatMoney(value: number | string | null | undefined) {
  return value == null || value === "" || !Number.isFinite(Number(value))
    ? "-"
    : rupiah.format(Number(value));
}

const todayStr = () => new Date().toLocaleDateString("en-CA");

export function KartuPiutangPage() {
  const {
    data = [],
    isLoading,
    isError,
    refetch,
    isFetching,
  } = useKartuPiutangSummary();
  const canWrite = usePermission()("kartu-piutang:write");
  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<number | null>(null);
  const [editing, setEditing] = useState<any | null>(null);

  // Keep selected in sync with latest data query result
  const selected = data.find((item) => item.id_invoice === selectedInvoiceId) ?? null;

  const columns: ColumnDef<KartuPiutangSummary>[] = [
    {
      accessorKey: "tanggal",
      header: "Tanggal",
      cell: ({ row }) => formatDate(row.original.tanggal),
    },
    {
      accessorKey: "outlet.nama_outlet",
      header: "Nama Outlet",
      cell: ({ row }) => row.original.outlet?.nama_outlet ?? "-",
    },
    { accessorKey: "id_invoice", header: "ID Invoice" },
    {
      accessorKey: "total_tagihan",
      header: "Total Tagihan",
      cell: ({ row }) => formatMoney(row.original.total_tagihan),
    },
    {
      accessorKey: "total_pembayaran",
      header: "Total Dibayar",
      cell: ({ row }) => formatMoney(row.original.total_pembayaran),
    },
    {
      accessorKey: "sisa_piutang",
      header: "Sisa Piutang",
      cell: ({ row }) => formatMoney(row.original.sisa_piutang),
    },
    {
      accessorKey: "status_pembayaran",
      header: "Status",
      cell: ({ row }) => {
        const status = row.original.status_pembayaran;
        let badgeClass = "bg-red-100 text-red-800 border-red-200";
        if (status === "LUNAS") {
          badgeClass = "bg-green-100 text-green-800 border-green-200";
        } else if (status === "DIBAYAR SEBAGIAN") {
          badgeClass = "bg-amber-100 text-amber-800 border-amber-200";
        }
        return (
          <Badge variant="outline" className={badgeClass}>
            {status}
          </Badge>
        );
      },
    },
    {
      id: "actions",
      header: "Aksi",
      cell: ({ row }) => (
        <RowActions
          onView={() => setSelectedInvoiceId(row.original.id_invoice)}
        />
      ),
    },
  ];

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Kartu Piutang Outlet</h1>
          <p className="text-sm text-muted-foreground">
            Ringkasan piutang per invoice penjualan kredit.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => void refetch()}
            disabled={isFetching}
          >
            <RefreshCw className={isFetching ? "animate-spin" : ""} />
            Refresh
          </Button>
          {canWrite && (
            <Button
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              <Plus /> Tambah Piutang (Manual)
            </Button>
          )}
        </div>
      </div>

      <DataTable
        columns={columns}
        data={data}
        isLoading={isLoading}
        isError={isError}
        globalFilter={search}
        toolbar={
          <SearchInput
            placeholder="Cari outlet atau invoice…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        }
      />

      <KartuPiutangForm
        key={`${editing?.id_piutang ?? "new"}-${formOpen}`}
        open={formOpen}
        onOpenChange={setFormOpen}
        piutang={editing}
      />
      <KartuPiutangDetailSummary
        summary={selected}
        onOpenChange={(open) => !open && setSelectedInvoiceId(null)}
      />
    </div>
  );
}

function KartuPiutangDetailSummary({
  summary,
  onOpenChange,
}: {
  summary: KartuPiutangSummary | null;
  onOpenChange: (open: boolean) => void;
}) {
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const canWrite = usePermission()("kartu-piutang:write");

  return (
    <>
      <Modal
        open={!!summary}
        onOpenChange={onOpenChange}
        title={summary ? `Detail Piutang Invoice #${summary.id_invoice}` : ""}
        className="sm:max-w-2xl"
      >
        {summary && (
          <div className="grid gap-4">
            <dl className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2">
              <div>
                <dt className="text-sm text-muted-foreground">ID Invoice</dt>
                <dd className="font-medium">{summary.id_invoice}</dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">Tanggal Invoice</dt>
                <dd className="font-medium">{formatDate(summary.tanggal)}</dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">Outlet</dt>
                <dd className="font-medium">{summary.outlet?.nama_outlet ?? "-"}</dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">Status Pembayaran</dt>
                <dd>
                  <Badge
                    variant="outline"
                    className={
                      summary.status_pembayaran === "LUNAS"
                        ? "bg-green-100 text-green-800 border-green-200"
                        : summary.status_pembayaran === "DIBAYAR SEBAGIAN"
                          ? "bg-amber-100 text-amber-800 border-amber-200"
                          : "bg-red-100 text-red-800 border-red-200"
                    }
                  >
                    {summary.status_pembayaran}
                  </Badge>
                </dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">Total Tagihan</dt>
                <dd className="font-medium">{formatMoney(summary.total_tagihan)}</dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">Total Dibayar</dt>
                <dd className="font-medium">{formatMoney(summary.total_pembayaran)}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-sm text-muted-foreground">Sisa Piutang</dt>
                <dd className="text-lg font-bold text-primary">
                  {formatMoney(summary.sisa_piutang)}
                </dd>
              </div>
            </dl>

            <div className="flex items-center justify-between pt-2">
              <h3 className="text-sm font-semibold">Riwayat Pembayaran</h3>
              {canWrite && summary.sisa_piutang > 0 && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setPaymentModalOpen(true)}
                >
                  <CreditCard className="h-4 w-4 mr-1.5" /> Catat Pembayaran
                </Button>
              )}
            </div>

            {summary.riwayat_pembayaran.length === 0 ? (
              <p className="text-sm text-muted-foreground italic">Belum ada riwayat pembayaran.</p>
            ) : (
              <div className="rounded-lg border divide-y">
                {summary.riwayat_pembayaran.map((p) => (
                  <div key={p.id_pembayaran} className="flex items-center justify-between p-3 text-sm">
                    <div>
                      <div className="font-medium">Pembayaran #{p.id_pembayaran}</div>
                      <div className="text-xs text-muted-foreground">{formatDate(p.tanggal)} • Metode: {p.metode}</div>
                    </div>
                    <div className="font-semibold text-green-600">{formatMoney(p.jumlah)}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>

      {summary && (
        <CatatPembayaranModal
          open={paymentModalOpen}
          onOpenChange={setPaymentModalOpen}
          invoiceId={summary.id_invoice}
          sisaPiutang={summary.sisa_piutang}
        />
      )}
    </>
  );
}

function CatatPembayaranModal({
  open,
  onOpenChange,
  invoiceId,
  sisaPiutang,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  invoiceId: number;
  sisaPiutang: number;
}) {
  const create = useCreatePembayaranInvoice();
  const queryClient = useQueryClient();
  const [tanggal, setTanggal] = useState(todayStr());
  const [jumlah, setJumlah] = useState(String(sisaPiutang));
  const [metode, setMetode] = useState("CASH");
  const [errors, setErrors] = useState<FieldErrors>({});

  const handleOpenChange = (isOpen: boolean) => {
    if (isOpen) {
      setTanggal(todayStr());
      setJumlah(String(sisaPiutang));
      setMetode("CASH");
      setErrors({});
    }
    onOpenChange(isOpen);
  };

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});
    const numJumlah = Number(jumlah);

    if (!Number.isFinite(numJumlah) || numJumlah <= 0) {
      setErrors({ jumlah: "Jumlah pembayaran harus lebih besar dari nol." });
      return;
    }
    if (numJumlah > sisaPiutang) {
      setErrors({ jumlah: `Pembayaran melebihi sisa piutang (${formatMoney(sisaPiutang)}).` });
      toast.error(`Pembayaran melebihi sisa piutang.`);
      return;
    }
    if (!tanggal || !metode) {
      toast.error("Tanggal dan metode pembayaran wajib diisi.");
      return;
    }

    create.mutate(
      {
        id_invoice: invoiceId,
        tanggal,
        jumlah: numJumlah,
        metode,
      },
      {
        onSuccess: async () => {
          toast.success("Pembayaran piutang berhasil dicatat");
          await queryClient.invalidateQueries({ queryKey: ["kartu-piutang"] });
          await queryClient.invalidateQueries({ queryKey: ["pembayaran-invoice"] });
          handleOpenChange(false);
        },
        onError: (error: Error) => {
          setErrors(fieldErrors(error));
          toast.error(errorMessage(error));
        },
      },
    );
  }

  return (
    <Modal
      open={open}
      onOpenChange={handleOpenChange}
      title={`Catat Pembayaran — Invoice #${invoiceId}`}
      className="sm:max-w-md"
    >
      <form onSubmit={onSubmit} className="grid gap-4">
        <div className="rounded-lg bg-muted p-3 text-sm">
          <span className="text-muted-foreground">Sisa Piutang: </span>
          <span className="font-semibold">{formatMoney(sisaPiutang)}</span>
        </div>

        <FormField
          label="Tanggal Pembayaran"
          htmlFor="tanggal"
          required
          error={errors.tanggal}
        >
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

        <FormField
          label="Jumlah Pembayaran"
          htmlFor="jumlah"
          required
          error={errors.jumlah}
        >
          <Input
            id="jumlah"
            name="jumlah"
            type="number"
            min="0.01"
            max={sisaPiutang}
            step="any"
            required
            value={jumlah}
            onChange={(e) => setJumlah(e.target.value)}
            aria-invalid={!!errors.jumlah}
          />
        </FormField>

        <FormField
          label="Metode Pembayaran"
          htmlFor="metode"
          required
          error={errors.metode}
          hint="Contoh: CASH, TRANSFER (maksimal 30 karakter)"
        >
          <SelectInput
            id="metode"
            name="metode"
            value={metode}
            onValueChange={setMetode}
            required
            options={[
              { value: "CASH", label: "CASH" },
              { value: "TRANSFER", label: "TRANSFER" },
              { value: "QRIS", label: "QRIS" },
            ]}
          />
        </FormField>

        <DialogFooter className="mt-4">
          <Button
            type="button"
            variant="outline"
            onClick={() => handleOpenChange(false)}
          >
            Batal
          </Button>
          <Button type="submit" disabled={create.isPending}>
            {create.isPending ? "Menyimpan…" : "Simpan Pembayaran"}
          </Button>
        </DialogFooter>
      </form>
    </Modal>
  );
}
