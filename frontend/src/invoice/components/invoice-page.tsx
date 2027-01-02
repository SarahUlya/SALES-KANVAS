import { useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { Plus, RefreshCw } from "lucide-react";
import { usePermission } from "@/auth/hooks/usePermission";
import { DataTable } from "@/components/shared/data-table";
import { RowActions } from "@/components/shared/row-actions";
import { SearchInput } from "@/components/shared/search-input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import { useInvoiceList } from "../hooks/useInvoice";
import type { Invoice } from "../types/invoice.types";
import { InvoiceDetail } from "./invoice-detail";
import { InvoiceForm } from "./invoice-form";

const invoiceMoney = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 2,
});

function money(value: number | string | null | undefined) {
  if (value == null || value === "" || !Number.isFinite(Number(value))) {
    return "-";
  }
  return invoiceMoney.format(Number(value));
}

export function InvoicePage() {
  const {
    data: invoiceData,
    isLoading,
    isError,
    refetch,
    isFetching,
  } = useInvoiceList();
  const canWrite = usePermission()("invoice:write");
  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [selected, setSelected] = useState<Invoice | null>(null);

  const data = invoiceData ?? [];

  const columns: ColumnDef<Invoice>[] = [
    { accessorKey: "id_invoice", header: "ID Invoice" },
    {
      accessorKey: "tanggal",
      header: "Tanggal",
      cell: ({ row }) => formatDate(row.original.tanggal),
    },
    {
      accessorKey: "outlet.nama_outlet",
      header: "Outlet",
      cell: ({ row }) => row.original.outlet?.nama_outlet ?? "-",
    },
    { accessorKey: "id_rencana", header: "ID Rencana Kanvas" },
    {
      accessorKey: "total",
      header: "Total",
      cell: ({ row }) => money(row.original.total),
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => <Badge variant="outline">{row.original.status}</Badge>,
    },
    {
      id: "actions",
      header: "Aksi",
      cell: ({ row }) => (
        <RowActions onView={() => setSelected(row.original)} />
      ),
    },
  ];

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Invoice Penjualan</h1>
          <p className="text-sm text-muted-foreground">
            Daftar invoice penjualan ke outlet.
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
            <Button onClick={() => setFormOpen(true)}>
              <Plus /> Tambah Invoice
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
            placeholder="Cari invoice atau outlet…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        }
      />

      <InvoiceForm
        key={formOpen ? "open" : "closed"}
        open={formOpen}
        onOpenChange={setFormOpen}
      />
      <InvoiceDetail
        invoice={selected}
        onOpenChange={(open) => !open && setSelected(null)}
      />
    </div>
  );
}
