import { useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { Plus, Receipt } from "lucide-react";
import { usePermission } from "@/auth/hooks/usePermission";
import { DataTable } from "@/components/shared/data-table";
import { RowActions } from "@/components/shared/row-actions";
import { SearchInput } from "@/components/shared/search-input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDate, formatRupiah } from "@/lib/format";
import { useKasbonOperasional } from "../hooks/useKasbonOperasional";
import type { KasbonOperasional } from "../types/kasbonOperasional.types";
import { KasbonOperasionalForm } from "./kasbon-operasional-form";
import { KasbonOperasionalDetailModal } from "./kasbon-operasional-detail-modal";
import { KasbonOperasionalSettlementModal } from "./kasbon-operasional-settlement-modal";

export function KasbonOperasionalPage() {
  const { data = [], isLoading, isError, refetch } = useKasbonOperasional();
  const canWrite = usePermission()("kasbon-operasional:write");

  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<KasbonOperasional | null>(null);
  const [selected, setSelected] = useState<KasbonOperasional | null>(null);
  const [settling, setSettling] = useState<KasbonOperasional | null>(null);

  const openForm = (kasbon: KasbonOperasional | null) => {
    setEditing(kasbon);
    setFormOpen(true);
  };

  const columns: ColumnDef<KasbonOperasional>[] = [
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
      accessorKey: "jumlah",
      header: "Jumlah",
      cell: ({ row }) => formatRupiah(row.original.jumlah),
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
    ...(canWrite
      ? [
          {
            id: "actions",
            cell: ({ row }) => {
              const item = row.original;
              const isDraftOrRevisi =
                item.status === "DRAFT" || item.status === "REVISI";

              return (
                <div className="flex items-center justify-end gap-1">
                  {isDraftOrRevisi && canWrite && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setSettling(item)}
                      title="Settlement Kasbon"
                    >
                      <Receipt className="h-3.5 w-3.5 text-amber-600" />
                      <span className="hidden sm:inline">Settle</span>
                    </Button>
                  )}
                  <RowActions
                    onView={() => setSelected(item)}
                    onEdit={isDraftOrRevisi ? () => openForm(item) : undefined}
                  />
                </div>
              );
            },
          } satisfies ColumnDef<KasbonOperasional>,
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
              placeholder="Cari kasbon operasional…"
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

      <KasbonOperasionalForm
        key={editing?.id_kasbon_operasional ?? "new"}
        open={formOpen}
        onOpenChange={setFormOpen}
        kasbon={editing}
      />

      <KasbonOperasionalDetailModal
        kasbon={selected}
        onOpenChange={(open) => !open && setSelected(null)}
      />

      <KasbonOperasionalSettlementModal
        kasbon={settling}
        onOpenChange={(open) => !open && setSettling(null)}
        onSuccess={() => void refetch()}
      />
    </>
  );
}
