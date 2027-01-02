import { useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { usePermission } from "@/auth/hooks/usePermission";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { DataTable } from "@/components/shared/data-table";
import { RowActions } from "@/components/shared/row-actions";
import { SearchInput } from "@/components/shared/search-input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/errors";
import {
  useDeleteTipeHarga,
  useSetTipeHargaStatus,
  useTipeHargaList,
} from "../hooks/useTipeHarga";
import type { TipeHarga } from "../types/tipeHarga.types";
import { TipeHargaForm } from "./tipe-harga-form";

export function TipeHargaPage() {
  const { data = [], isLoading, isError } = useTipeHargaList();
  const remove = useDeleteTipeHarga();
  const setStatus = useSetTipeHargaStatus();
  const canWrite = usePermission()("tipe-harga:write");

  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<TipeHarga | null>(null);
  const [deleting, setDeleting] = useState<TipeHarga | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);

  const openForm = (row: TipeHarga | null) => {
    setEditing(row);
    setFormOpen(true);
  };

  const handleToggleStatus = (tipe: TipeHarga) => {
    const nextStatus = !tipe.is_active;
    setTogglingId(tipe.id_tipe_harga);
    setStatus.mutate(
      { id_tipe_harga: tipe.id_tipe_harga, is_active: nextStatus },
      {
        onSuccess: () => {
          toast.success(
            `Tipe harga berhasil di${nextStatus ? "aktifkan" : "nonaktifkan"}`,
          );
          setTogglingId(null);
        },
        onError: (err) => {
          toast.error(errorMessage(err));
          setTogglingId(null);
        },
      },
    );
  };

  const columns: ColumnDef<TipeHarga>[] = [
    {
      accessorKey: "nama_tipe",
      header: "Nama Tipe",
      cell: ({ row }) => (
        <span className="font-medium">{row.original.nama_tipe}</span>
      ),
    },
    {
      accessorKey: "is_active",
      header: "Status",
      cell: ({ row }) => (
        <Badge variant={row.original.is_active ? "default" : "outline"}>
          {row.original.is_active ? "Aktif" : "Nonaktif"}
        </Badge>
      ),
    },
    ...(canWrite
      ? [
          {
            id: "actions",
            header: "Aksi",
            cell: ({ row }) => {
              const rowItem = row.original;
              const isCurrentToggling =
                togglingId === rowItem.id_tipe_harga && setStatus.isPending;

              return (
                <div className="flex items-center justify-end gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={isCurrentToggling}
                    onClick={() => handleToggleStatus(rowItem)}
                  >
                    {isCurrentToggling
                      ? "Memproses…"
                      : rowItem.is_active
                        ? "Nonaktifkan"
                        : "Aktifkan"}
                  </Button>
                  <RowActions
                    onEdit={() => openForm(rowItem)}
                    onDelete={() => setDeleting(rowItem)}
                  />
                </div>
              );
            },
          } satisfies ColumnDef<TipeHarga>,
        ]
      : []),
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
              placeholder="Cari tipe harga…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {canWrite && (
              <Button className="ml-auto" onClick={() => openForm(null)}>
                <Plus /> Tambah
              </Button>
            )}
          </>
        }
      />

      <TipeHargaForm
        open={formOpen}
        onOpenChange={setFormOpen}
        tipeHarga={editing}
      />

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(isOpen) => !isOpen && setDeleting(null)}
        title="Hapus tipe harga?"
        description={`"${deleting?.nama_tipe}" akan dihapus.`}
        isPending={remove.isPending}
        onConfirm={() =>
          deleting &&
          remove.mutate(deleting.id_tipe_harga, {
            onSuccess: () => {
              toast.success("Tipe harga dihapus");
              setDeleting(null);
            },
            onError: (err) => toast.error(errorMessage(err)),
          })
        }
      />
    </>
  );
}
