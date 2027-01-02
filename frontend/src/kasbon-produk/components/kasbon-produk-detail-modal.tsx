import { useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle, Truck } from "lucide-react";
import { toast } from "sonner";
import { usePermission } from "@/auth/hooks/usePermission";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Modal } from "@/components/shared/modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { errorMessage } from "@/lib/errors";
import { formatDate } from "@/lib/format";
import { useProducts } from "@/master/product/hooks/useProduct";
import {
  useApproveKasbonProduk,
  useKasbonProdukDetail,
} from "../hooks/useKasbonProduk";
import type { KasbonProduk } from "../types/kasbonProduk.types";
import { KasbonProdukOnloadingModal } from "./kasbon-produk-onloading-modal";

type Props = {
  kasbon: KasbonProduk | null;
  onOpenChange: (open: boolean) => void;
  onActionSuccess?: () => void;
};

export function KasbonProdukDetailModal({
  kasbon,
  onOpenChange,
  onActionSuccess,
}: Props) {
  const hasListDetails = kasbon?.detailKasbonProduk !== undefined;
  const detailQuery = useKasbonProdukDetail(
    kasbon?.id_kasbon_produk ?? 0,
    !!kasbon && !hasListDetails,
  );
  const {
    data: products = [],
    isLoading: productsLoading,
    isError: productsError,
  } = useProducts();

  const approveMutation = useApproveKasbonProduk();
  const canApprove = usePermission()("kasbon-produk:approve");
  const canOnload = usePermission()("kasbon-produk:onloading");

  const [confirmApproveOpen, setConfirmApproveOpen] = useState(false);
  const [onloadingModalOpen, setOnloadingModalOpen] = useState(false);

  const transaction = hasListDetails ? kasbon : detailQuery.data ?? kasbon;
  const details = transaction?.detailKasbonProduk;
  const productNames = new Map(
    products.map((product) => [product.id_produk, product.nama_produk]),
  );
  const needsProductLookup =
    details?.some((detail) => !detail.produk?.nama_produk) ?? false;

  const isDraft = transaction?.status === "DRAFT";
  const isDisetujui = transaction?.status === "DISETUJUI";

  const handleApprove = () => {
    if (!transaction) return;
    approveMutation.mutate(transaction.id_kasbon_produk, {
      onSuccess: () => {
        toast.success("Kasbon produk berhasil disetujui");
        setConfirmApproveOpen(false);
        void detailQuery.refetch();
        onActionSuccess?.();
      },
      onError: (err) => {
        toast.error(errorMessage(err));
      },
    });
  };

  return (
    <>
      <Modal
        open={!!kasbon}
        onOpenChange={onOpenChange}
        title={`Detail Kasbon Produk${kasbon ? ` #${kasbon.id_kasbon_produk}` : ""}`}
        className="sm:max-w-2xl"
      >
        {transaction && (
          <div className="grid gap-5">
            <dl className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2">
              <div>
                <dt className="text-sm text-muted-foreground">
                  ID Kasbon Produk
                </dt>
                <dd className="font-medium">{transaction.id_kasbon_produk}</dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">Karyawan</dt>
                <dd className="font-medium">
                  {transaction.karyawan?.nama ?? "-"}
                </dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">Tanggal</dt>
                <dd className="font-medium">
                  {formatDate(transaction.tanggal)}
                </dd>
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
              <div className="sm:col-span-2">
                <dt className="text-sm text-muted-foreground">Keterangan</dt>
                <dd className="font-medium">{transaction.keterangan || "-"}</dd>
              </div>
            </dl>

            {/* Action Bar */}
            {((isDraft && canApprove) || (isDisetujui && canOnload)) && (
              <div className="flex flex-wrap items-center justify-end gap-2 rounded-lg border bg-muted/40 p-3">
                {isDraft && canApprove && (
                  <Button
                    type="button"
                    onClick={() => setConfirmApproveOpen(true)}
                  >
                    <CheckCircle className="h-4 w-4" /> Setujui (ACC)
                  </Button>
                )}
                {isDisetujui && canOnload && (
                  <Button
                    type="button"
                    onClick={() => setOnloadingModalOpen(true)}
                  >
                    <Truck className="h-4 w-4" /> Proses Onloading
                  </Button>
                )}
              </div>
            )}

            <section className="grid gap-2">
              <h3 className="font-medium">Rincian Produk</h3>
              {detailQuery.isLoading && !hasListDetails ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  Memuat rincian produk…
                </p>
              ) : detailQuery.isError && !hasListDetails ? (
                <div className="grid justify-items-center gap-2 py-6 text-center">
                  <p className="text-sm text-destructive">
                    Gagal memuat rincian produk.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void detailQuery.refetch()}
                  >
                    Coba lagi
                  </Button>
                </div>
              ) : !details?.length ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  Belum ada rincian produk.
                </p>
              ) : (
                <>
                  {needsProductLookup && productsLoading && (
                    <p className="text-sm text-muted-foreground">
                      Memuat nama produk…
                    </p>
                  )}
                  {needsProductLookup && productsError && (
                    <p className="text-sm text-destructive">
                      Nama produk tidak dapat dimuat. ID produk tetap ditampilkan.
                    </p>
                  )}
                  <div className="overflow-hidden rounded-lg border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Nama Produk</TableHead>
                          <TableHead>ID Produk</TableHead>
                          <TableHead className="text-right">Kuantitas</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {details.map((detail) => (
                          <TableRow key={detail.id_detail_kasbon}>
                            <TableCell>
                              {detail.produk?.nama_produk ??
                                productNames.get(detail.id_produk) ??
                                `ID ${detail.id_produk}`}
                            </TableCell>
                            <TableCell>{detail.id_produk}</TableCell>
                            <TableCell className="text-right">
                              {detail.qty}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </>
              )}
            </section>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={confirmApproveOpen}
        onOpenChange={setConfirmApproveOpen}
        title="Setujui Kasbon Produk?"
        description={`Kasbon produk #${transaction?.id_kasbon_produk} akan disetujui (ACC). Aksi ini tidak dapat dibatalkan.`}
        confirmLabel="Setujui (ACC)"
        destructive={false}
        isPending={approveMutation.isPending}
        onConfirm={handleApprove}
      />

      <KasbonProdukOnloadingModal
        kasbon={transaction}
        open={onloadingModalOpen}
        onOpenChange={setOnloadingModalOpen}
        onSuccess={() => {
          void detailQuery.refetch();
          onActionSuccess?.();
        }}
      />
    </>
  );
}
