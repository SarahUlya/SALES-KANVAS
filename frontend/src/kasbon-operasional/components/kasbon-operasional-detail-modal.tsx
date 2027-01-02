import { Link } from "react-router-dom";
import { Modal } from "@/components/shared/modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDate, formatRupiah } from "@/lib/format";
import { useKasbonOperasionalDetail } from "../hooks/useKasbonOperasional";
import type { KasbonOperasional } from "../types/kasbonOperasional.types";

type Props = {
  kasbon: KasbonOperasional | null;
  onOpenChange: (open: boolean) => void;
};

export function KasbonOperasionalDetailModal({
  kasbon,
  onOpenChange,
}: Props) {
  const detailQuery = useKasbonOperasionalDetail(
    kasbon?.id_kasbon_operasional ?? 0,
    !!kasbon,
  );

  const transaction = detailQuery.data ?? kasbon;

  return (
    <Modal
      open={!!kasbon}
      onOpenChange={onOpenChange}
      title={`Detail Kasbon Operasional${kasbon ? ` #${kasbon.id_kasbon_operasional}` : ""}`}
      className="sm:max-w-xl"
    >
      {detailQuery.isLoading && !kasbon ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          Memuat detail kasbon…
        </p>
      ) : detailQuery.isError && !kasbon ? (
        <div className="grid justify-items-center gap-2 py-6 text-center">
          <p className="text-sm text-destructive">Gagal memuat detail kasbon.</p>
          <Button
            type="button"
            variant="outline"
            onClick={() => void detailQuery.refetch()}
          >
            Coba lagi
          </Button>
        </div>
      ) : transaction ? (
        <div className="grid gap-5">
          <dl className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2">
            <div>
              <dt className="text-sm text-muted-foreground">ID Kasbon Operasional</dt>
              <dd className="font-medium">{transaction.id_kasbon_operasional}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Karyawan</dt>
              <dd className="font-medium">{transaction.karyawan?.nama ?? "-"}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Tanggal</dt>
              <dd className="font-medium">{formatDate(transaction.tanggal)}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Status</dt>
              <dd className="flex items-center gap-2">
                <Badge variant="outline">{transaction.status}</Badge>
              </dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Plan Asal</dt>
              <dd className="font-medium">
                {transaction.id_rencana ? (
                  <Link
                    to={`/plan/${transaction.id_rencana}`}
                    className="text-primary underline hover:text-primary/80"
                  >
                    Plan #{transaction.id_rencana}
                    {transaction.rencanaKanvas?.wilayahKanvas?.nama_wilayah
                      ? ` (${transaction.rencanaKanvas.wilayahKanvas.nama_wilayah})`
                      : ""}
                  </Link>
                ) : (
                  <span className="text-muted-foreground">Tidak terkait Plan</span>
                )}
              </dd>
            </div>
            {transaction.rencanaKanvas?.tanggal && (
              <div>
                <dt className="text-sm text-muted-foreground">Tanggal Plan</dt>
                <dd className="font-medium">
                  {formatDate(transaction.rencanaKanvas.tanggal)}
                </dd>
              </div>
            )}
            <div>
              <dt className="text-sm text-muted-foreground">Jumlah (Awal)</dt>
              <dd className="font-medium">{formatRupiah(transaction.jumlah)}</dd>
            </div>
            {transaction.total_pengeluaran != null && (
              <div>
                <dt className="text-sm text-muted-foreground">Total Pengeluaran</dt>
                <dd className="font-medium">
                  {formatRupiah(transaction.total_pengeluaran)}
                </dd>
              </div>
            )}
            {transaction.sisa_uang != null && (
              <div>
                <dt className="text-sm text-muted-foreground">Sisa Uang</dt>
                <dd className="font-medium">
                  {formatRupiah(transaction.sisa_uang)}
                </dd>
              </div>
            )}
            {transaction.tanggal_settlement && (
              <div>
                <dt className="text-sm text-muted-foreground">Tanggal Settlement</dt>
                <dd className="font-medium">
                  {formatDate(transaction.tanggal_settlement)}
                </dd>
              </div>
            )}
            <div className="sm:col-span-2">
              <dt className="text-sm text-muted-foreground">Keterangan</dt>
              <dd className="font-medium">{transaction.keterangan || "-"}</dd>
            </div>
          </dl>
        </div>
      ) : null}
    </Modal>
  );
}
