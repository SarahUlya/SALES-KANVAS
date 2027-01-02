import { useState, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Pencil, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { SelectInput } from "@/components/shared/select-input";
import { usePermission } from "@/auth/hooks/usePermission";
import { formatDate, formatRupiah } from "@/lib/format";
import { errorMessage } from "@/lib/errors";
import { KasbonTerpaduForm } from "@/kasbon-produk/components/kasbon-terpadu-form";
import { usePlan, useUpdatePlanStatus } from "../hooks/usePlan";
import { PLAN_STATUSES, type Plan, type PlanStatus } from "../types/plan.types";
import { PlanStatusBadge, STATUS_LABEL } from "./plan-status-badge";

export function PlanDetailPage() {
  const planId = Number(useParams().id);
  const { data: plan, isLoading, isError, refetch } = usePlan(planId);
  const canWrite = usePermission()("plan:write");
  const canCreateKasbon =
    usePermission()("kasbon-produk:write") ||
    usePermission()("kasbon:terpadu:create") ||
    canWrite;

  const [kasbonTerpaduOpen, setKasbonTerpaduOpen] = useState(false);

  if (isLoading)
    return <p className="text-sm text-muted-foreground">Memuat…</p>;
  if (isError || !plan)
    return (
      <p className="text-sm text-muted-foreground">Plan tidak ditemukan.</p>
    );

  const editable = canWrite && plan.status !== "BATAL";
  const orderedOutlets = [...(plan.detailRencana ?? [])].sort(
    (a, b) => a.urutan - b.urutan,
  );
  const teamMembers = plan.anggota ?? [];

  const hasKasbonProduk = !!plan.kasbonProduk;
  const hasKasbonOperasional = !!plan.kasbonOperasional;
  const bothKasbonExist = hasKasbonProduk && hasKasbonOperasional;
  const partialKasbonExist =
    (hasKasbonProduk || hasKasbonOperasional) && !bothKasbonExist;

  const canShowCreateButton =
    plan.status === "DISETUJUI" &&
    canCreateKasbon &&
    !bothKasbonExist &&
    !partialKasbonExist;

  return (
    <div className="mx-auto grid max-w-4xl gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <Link
            to="/plan"
            className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" /> Daftar plan
          </Link>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-semibold">
              Sales Kanvas Plan #{plan.id_rencana}
            </h2>
            <PlanStatusBadge status={plan.status} />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canShowCreateButton && (
            <Button onClick={() => setKasbonTerpaduOpen(true)}>
              <Wallet /> Buat Kasbon Terpadu
            </Button>
          )}
          {editable && (
            <>
              <StatusControl plan={plan} />
              <Button
                variant="outline"
                nativeButton={false}
                render={<Link to={`/plan/${plan.id_rencana}/edit`} />}
              >
                <Pencil /> Edit Plan
              </Button>
            </>
          )}
        </div>
      </div>

      <dl className="grid gap-4 rounded-lg border p-4 text-sm sm:grid-cols-3">
        <Info label="ID Rencana">{plan.id_rencana}</Info>
        <Info label="Tanggal Rencana">{formatDate(plan.tanggal)}</Info>
        <Info label="Status">
          <PlanStatusBadge status={plan.status} />
        </Info>
        <Info label="Primary Karyawan">{plan.karyawan?.nama ?? "-"}</Info>
        <Info label="Wilayah">
          {plan.wilayahKanvas?.nama_wilayah ?? "-"}
        </Info>
        <Info label="Kendaraan">
          {plan.kendaraan?.nomor_plat ?? "-"}
        </Info>
      </dl>

      {partialKasbonExist && (
        <div className="rounded-md border border-amber-500/50 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-200">
          Perhatian: Data Kasbon Terpadu belum lengkap (hanya salah satu kasbon yang tercatat).
        </div>
      )}

      {(hasKasbonProduk || hasKasbonOperasional) && (
        <section className="grid gap-4">
          <h3 className="font-semibold text-base">Kasbon Plan</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            {plan.kasbonProduk && (
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">
                    Kasbon Produk #{plan.kasbonProduk.id_kasbon_produk}
                  </CardTitle>
                  <Badge variant="outline">{plan.kasbonProduk.status}</Badge>
                </CardHeader>
                <CardContent className="grid gap-3 text-sm pt-2">
                  <div className="grid grid-cols-2 gap-1">
                    <span className="text-muted-foreground">Karyawan:</span>
                    <span className="font-medium text-right">
                      {plan.kasbonProduk.karyawan?.nama ?? "-"}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    <span className="text-muted-foreground">Tanggal:</span>
                    <span className="font-medium text-right">
                      {formatDate(plan.kasbonProduk.tanggal)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    <span className="text-muted-foreground">Keterangan:</span>
                    <span className="font-medium text-right">
                      {plan.kasbonProduk.keterangan || "-"}
                    </span>
                  </div>
                  <div className="grid gap-1 pt-2 border-t">
                    <span className="text-xs font-medium text-muted-foreground">
                      Rincian Produk:
                    </span>
                    {plan.kasbonProduk.detailKasbonProduk &&
                    plan.kasbonProduk.detailKasbonProduk.length > 0 ? (
                      <ul className="grid gap-1 text-xs">
                        {plan.kasbonProduk.detailKasbonProduk.map((d) => (
                          <li
                            key={d.id_detail_kasbon}
                            className="flex justify-between items-center bg-muted/40 p-1.5 rounded"
                          >
                            <span>
                              {d.produk?.nama_produk ?? `Produk #${d.id_produk}`}
                            </span>
                            <span className="font-medium">Qty: {d.qty}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        Tidak ada rincian produk.
                      </span>
                    )}
                  </div>
                </CardContent>
              </Card>
            )}

            {plan.kasbonOperasional && (
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">
                    Kasbon Operasional #{plan.kasbonOperasional.id_kasbon_operasional}
                  </CardTitle>
                  <Badge variant="outline">{plan.kasbonOperasional.status}</Badge>
                </CardHeader>
                <CardContent className="grid gap-3 text-sm pt-2">
                  <div className="grid grid-cols-2 gap-1">
                    <span className="text-muted-foreground">Karyawan:</span>
                    <span className="font-medium text-right">
                      {plan.kasbonOperasional.karyawan?.nama ?? "-"}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    <span className="text-muted-foreground">Tanggal:</span>
                    <span className="font-medium text-right">
                      {formatDate(plan.kasbonOperasional.tanggal)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    <span className="text-muted-foreground">Jumlah (Awal):</span>
                    <span className="font-medium text-right">
                      {formatRupiah(plan.kasbonOperasional.jumlah)}
                    </span>
                  </div>
                  {plan.kasbonOperasional.total_pengeluaran != null && (
                    <div className="grid grid-cols-2 gap-1">
                      <span className="text-muted-foreground">Total Pengeluaran:</span>
                      <span className="font-medium text-right">
                        {formatRupiah(plan.kasbonOperasional.total_pengeluaran)}
                      </span>
                    </div>
                  )}
                  {plan.kasbonOperasional.sisa_uang != null && (
                    <div className="grid grid-cols-2 gap-1">
                      <span className="text-muted-foreground">Sisa Uang:</span>
                      <span className="font-medium text-right text-emerald-600">
                        {formatRupiah(plan.kasbonOperasional.sisa_uang)}
                      </span>
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-1">
                    <span className="text-muted-foreground">Keterangan:</span>
                    <span className="font-medium text-right">
                      {plan.kasbonOperasional.keterangan || "-"}
                    </span>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </section>
      )}

      {teamMembers.length > 0 && (
        <ItemsTable
          title="Tim Anggota Plan"
          head={["Nama Karyawan", "Role", "Status"]}
        >
          {teamMembers.map((member, index) => (
            <TableRow key={member.id_anggota ?? index}>
              <TableCell className="font-medium">
                {member.karyawan?.nama ?? `Karyawan #${member.id_karyawan}`}
              </TableCell>
              <TableCell>{member.role || "-"}</TableCell>
              <TableCell>
                {member.is_primary ? (
                  <Badge variant="default">Primary</Badge>
                ) : (
                  <Badge variant="outline">Anggota</Badge>
                )}
              </TableCell>
            </TableRow>
          ))}
        </ItemsTable>
      )}

      <ItemsTable
        title="Rencana Outlet"
        head={["Urutan", "Nama Outlet", "Alamat", "No. Telepon"]}
      >
        {orderedOutlets.map((detail) => (
          <TableRow key={detail.id_detail_rencana}>
            <TableCell className="tabular-nums">{detail.urutan}</TableCell>
            <TableCell className="font-medium">
              {detail.outlet?.nama_outlet ?? "-"}
            </TableCell>
            <TableCell>{detail.outlet?.alamat || "-"}</TableCell>
            <TableCell>{detail.outlet?.no_hp || "-"}</TableCell>
          </TableRow>
        ))}
      </ItemsTable>

      <KasbonTerpaduForm
        plan={plan}
        open={kasbonTerpaduOpen}
        onOpenChange={setKasbonTerpaduOpen}
        onSuccess={() => void refetch()}
      />
    </div>
  );
}

function Info({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={className}>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}

function ItemsTable({
  title,
  head,
  children,
}: {
  title: string;
  head: string[];
  children: ReactNode[];
}) {
  return (
    <section className="grid gap-2">
      <h3 className="font-medium">{title}</h3>
      <div className="overflow-hidden rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              {head.map((h) => (
                <TableHead key={h}>{h}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {children.length ? (
              children
            ) : (
              <TableRow>
                <TableCell
                  colSpan={head.length}
                  className="text-center text-muted-foreground"
                >
                  Tidak ada data.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}

// REVISI hanya terjadi lewat tombol Revisi, bukan dipilih manual.
const SELECTABLE = PLAN_STATUSES.filter((s) => s !== "REVISI");

function StatusControl({ plan }: { plan: Plan }) {
  const update = useUpdatePlanStatus();
  const [next, setNext] = useState<PlanStatus | "">("");

  return (
    <>
      <SelectInput
        aria-label="Ubah status"
        className="w-40"
        placeholder="Ubah status…"
        // Kosong lagi setelah dialog ditutup, jadi selalu tampil placeholder.
        value={next}
        onValueChange={(v) => setNext(v as PlanStatus | "")}
        options={SELECTABLE.filter((s) => s !== plan.status).map((s) => ({
          value: s,
          label: STATUS_LABEL[s],
        }))}
      />

      <ConfirmDialog
        open={!!next}
        onOpenChange={(o) => !o && setNext("")}
        title={`Ubah status ke ${next ? STATUS_LABEL[next] : ""}?`}
        description={
          next === "BATAL"
            ? "Membatalkan Plan akan secara otomatis membatalkan seluruh muat barang (Produk Out), faktur penjualan (Invoice), retur, dan stok terkait."
            : `Status rencana #${plan.id_rencana} akan diubah dari ${STATUS_LABEL[plan.status]}.`
        }
        confirmLabel="Ubah Status"
        destructive={next === "BATAL"}
        isPending={update.isPending}
        onConfirm={() =>
          next &&
          update.mutate(
            { id_rencana: plan.id_rencana, status: next },
            {
              onSuccess: () => {
                toast.success(`Status diubah ke ${STATUS_LABEL[next]}`);
                setNext("");
              },
              onError: (err) => toast.error(errorMessage(err)),
            },
          )
        }
      />
    </>
  );
}
