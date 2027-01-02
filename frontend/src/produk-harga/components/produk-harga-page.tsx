import { useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { Plus } from "lucide-react";
import { usePermission } from "@/auth/hooks/usePermission";
import { DataTable } from "@/components/shared/data-table";
import { RowActions } from "@/components/shared/row-actions";
import { SearchInput } from "@/components/shared/search-input";
import { Button } from "@/components/ui/button";
import { formatRupiah } from "@/lib/format";
import { useProdukHargaList } from "../hooks/useProdukHarga";
import { ProdukHargaForm } from "./produk-harga-form";

type ProductPriceRow = {
  id_produk: number;
  nama_produk: string;
  prices: Array<{ nama_tipe: string; harga: string | number; is_active: boolean }>;
};

export function ProdukHargaPage() {
  const { data = [], isLoading, isError } = useProdukHargaList();
  const canWrite = usePermission()("produk-harga:write");

  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState<number | null>(null);

  const openForm = (productId: number | null) => {
    setSelectedProductId(productId);
    setFormOpen(true);
  };

  // Group by product
  const groupedMap = new Map<
    number,
    { id_produk: number; nama_produk: string; prices: Map<number, { nama_tipe: string; harga: string | number; is_active: boolean }> }
  >();

  data.forEach((ph) => {
    if (!groupedMap.has(ph.id_produk)) {
      groupedMap.set(ph.id_produk, {
        id_produk: ph.id_produk,
        nama_produk: ph.produk?.nama_produk ?? `Produk #${ph.id_produk}`,
        prices: new Map(),
      });
    }
    if (ph.tipeHarga) {
      groupedMap.get(ph.id_produk)?.prices.set(ph.id_tipe_harga, {
        nama_tipe: ph.tipeHarga.nama_tipe,
        harga: ph.harga,
        is_active: ph.tipeHarga.is_active,
      });
    }
  });

  const tableData: ProductPriceRow[] = Array.from(groupedMap.values()).map((g) => ({
    id_produk: g.id_produk,
    nama_produk: g.nama_produk,
    prices: Array.from(g.prices.values()),
  }));

  const columns: ColumnDef<ProductPriceRow>[] = [
    {
      accessorKey: "nama_produk",
      header: "Produk",
      cell: ({ row }) => (
        <span className="font-medium">{row.original.nama_produk}</span>
      ),
    },
    {
      id: "daftar_harga",
      header: "Daftar Harga",
      cell: ({ row }) => {
        const prices = row.original.prices;
        if (!prices.length) return <span className="text-muted-foreground">-</span>;
        return (
          <div className="flex flex-wrap gap-1.5">
            {prices.map((p, idx) => (
              <span
                key={idx}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs ${
                  p.is_active ? "bg-background" : "bg-muted/50 text-muted-foreground"
                }`}
              >
                <strong>{p.nama_tipe}:</strong> {formatRupiah(p.harga)}
                {!p.is_active && <span className="text-[10px]">(Nonaktif)</span>}
              </span>
            ))}
          </div>
        );
      },
    },
    ...(canWrite
      ? [
          {
            id: "actions",
            header: "Aksi",
            cell: ({ row }) => (
              <RowActions
                onEdit={() => openForm(row.original.id_produk)}
              />
            ),
          } satisfies ColumnDef<ProductPriceRow>,
        ]
      : []),
  ];

  return (
    <>
      <DataTable
        columns={columns}
        data={tableData}
        isLoading={isLoading}
        isError={isError}
        globalFilter={search}
        toolbar={
          <>
            <SearchInput
              placeholder="Cari produk…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            {canWrite && (
              <Button className="ml-auto" onClick={() => openForm(null)}>
                <Plus /> Tambah Harga Produk
              </Button>
            )}
          </>
        }
      />

      <ProdukHargaForm
        key={selectedProductId ?? "new"}
        open={formOpen}
        onOpenChange={setFormOpen}
        selectedProductId={selectedProductId}
      />
    </>
  );
}
