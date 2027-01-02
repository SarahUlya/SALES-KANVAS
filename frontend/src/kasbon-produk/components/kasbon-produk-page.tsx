import { useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { CheckCircle, Plus, Truck } from "lucide-react";
import { toast } from "sonner";
import { usePermission } from "@/auth/hooks/usePermission";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { DataTable } from "@/components/shared/data-table";
import { RowActions } from "@/components/shared/row-actions";
import { SearchInput } from "@/components/shared/search-input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/errors";
import { formatDate } from "@/lib/format";
import {
  useApproveKasbonProduk,
  useKasbonProduk,
} from "../hooks/useKasbonProduk";
import type { KasbonProduk } from "../types/kasbonProduk.types";
import { KasbonProdukForm } from "./kasbon-produk-form";
import { KasbonProdukDetailModal } from "./kasbon-produk-detail-modal";
import { KasbonProdukOnloadingModal } from "./kasbon-produk-onloading-modal";

export function KasbonProdukPage() {
  const { data = [], isLoading, isError, refetch } = useKasbonProduk();
  const canWrite = usePermission()("kasbon-produk:write");
  const canApprove = usePermission()("kasbon-produk:approve");
  const canOnload = usePermission()("kasbon-produk:onloading");

  const approveMutation = useApproveKasbonProduk();

  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [selected, setSelected] = useState<KasbonProduk | null>(null);
  const [approving, setApproving] = useState<KasbonProduk | null>(null);
  const [onloadingItem, setOnloadingItem] = useState<KasbonProduk | null>(null);

  const handleApproveRow = () => {
    if (!approving) return;
    approveMutation.mutate(approving.id_kasbon_produk, {
      onSuccess: () => {
        toast.success("Kasbon produk berhasil disetujui");
        setApproving(null);
        void refetch();
      },
      onError: (err) => {
        toast.error(errorMessage(err));
      },
    });
  };

  const columns: ColumnDef<KasbonProduk>[] = [
    {
      accessorKey: "tanggal",
      header: "Tanggal",
      cell: ({ row }) => formatDate(row.original.tanggal),
    },
    {
      accessorKey: "karyawan.nama",
      header: "Karyawan",
      cell: ({ row }) => row.original.karyawan?.nama ?? "-",
    },
    {
      id: "produk",
      header: "Produk",
      cell: ({ row }) =>
        row.original.detailKasbonProduk
          ?.map(
            (detail) => `ID ${detail.id_produk} (${detail.qty})`,
          )
          .join(", ") ?? "-",
    },
    {
      accessorKey: "keterangan",
      header: "Keterangan",
      cell: ({ row }) => row.original.keterangan || "-",
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => <Badge variant="outline">{row.original.status}</Badge>,
    },
    {
      id: "actions",
      header: "Aksi",
      cell: ({ row }) => {
        const item = row.original;
        const isDraft = item.status === "DRAFT";
        const isDisetujui = item.status === "DISETUJUI";

        return (
          <div className="flex items-center justify-end gap-1">
            {isDraft && canApprove && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setApproving(item)}
                title="Setujui (ACC)"
              >
                <CheckCircle className="h-3.5 w-3.5 text-emerald-600" />
                <span className="hidden sm:inline">ACC</span>
              </Button>
            )}
            {isDisetujui && canOnload && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setOnloadingItem(item)}
                title="Proses Onloading"
              >
                <Truck className="h-3.5 w-3.5 text-blue-600" />
                <span className="hidden sm:inline">Onloading</span>
              </Button>
            )}
            <RowActions onView={() => setSelected(item)} />
          </div>
        );
      },
    },
  ];

  return (
    <>
      <DataTable
        columns={columns}
        data={data}
        isLoading={isLoading}
        isError={isError}
        globalFilter={search}
        toolbar={
          <>
            <SearchInput
              placeholder="Cari kasbon produk…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            {canWrite && (
              <Button className="ml-auto" onClick={() => setFormOpen(true)}>
                <Plus /> Tambah
              </Button>
            )}
          </>
        }
      />

      <KasbonProdukForm
        key={formOpen ? "open" : "closed"}
        open={formOpen}
        onOpenChange={setFormOpen}
      />
      <KasbonProdukDetailModal
        kasbon={selected}
        onOpenChange={(open) => !open && setSelected(null)}
        onActionSuccess={() => void refetch()}
      />

      <ConfirmDialog
        open={!!approving}
        onOpenChange={(open) => !open && setApproving(null)}
        title="Setujui Kasbon Produk?"
        description={`Kasbon produk #${approving?.id_kasbon_produk} akan disetujui (ACC). Aksi ini tidak dapat dibatalkan.`}
        confirmLabel="Setujui (ACC)"
        destructive={false}
        isPending={approveMutation.isPending}
        onConfirm={handleApproveRow}
      />

      <KasbonProdukOnloadingModal
        kasbon={onloadingItem}
        open={!!onloadingItem}
        onOpenChange={(open) => !open && setOnloadingItem(null)}
        onSuccess={() => void refetch()}
      />
    </>
  );
}
