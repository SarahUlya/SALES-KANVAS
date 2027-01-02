import { useState, type SubmitEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Plus, Trash2, UserCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/shared/form-field";
import { SelectInput } from "@/components/shared/select-input";
import { Input } from "@/components/ui/input";
import { useEmployees } from "@/master/employee/hooks/useEmployee";
import { useMarketAreas } from "@/master/market-area/hooks/useMarketArea";
import { useOutlets } from "@/master/outlet/hooks/useOutlet";
import { useVehicles } from "@/master/vehicle/hooks/useVehicle";
import { errorMessage } from "@/lib/errors";
import { toDateInput } from "@/lib/format";
import { fieldErrors, num, text, type FieldErrors } from "@/lib/form";
import { useCreatePlan, usePlan, useRevisePlan } from "../hooks/usePlan";
import {
  PLAN_STATUSES,
  type Plan,
  type PlanMemberPayload,
  type PlanOutletPayload,
  type PlanPayload,
} from "../types/plan.types";
import { PlanDetailRencanaFields } from "./plan-detail-rencana-fields";

export function PlanFormPage() {
  const planId = Number(useParams().id ?? 0);
  const { data: plan, isLoading, isError } = usePlan(planId);

  if (planId) {
    if (isLoading) return <p className="text-sm text-muted-foreground">Memuat…</p>;
    if (isError || !plan) return <p className="text-sm text-muted-foreground">Plan tidak ditemukan.</p>;
    if (plan.status === "BATAL") {
      return <p className="text-sm text-muted-foreground">Plan yang sudah dibatalkan tidak dapat direvisi.</p>;
    }
  }
  return <PlanForm key={planId} plan={plan ?? null} />;
}

const today = () => new Date().toLocaleDateString("en-CA");

type MemberRow = {
  key: number;
  id_karyawan: string;
  role: string;
  is_primary: boolean;
};

const initialMembers = (plan: Plan | null): MemberRow[] => {
  if (plan?.anggota?.length) {
    return plan.anggota.map((member, index) => ({
      key: member.id_anggota ?? (index + 1),
      id_karyawan: String(member.id_karyawan),
      role: member.role || "Sales",
      is_primary: Boolean(member.is_primary),
    }));
  }
  if (plan?.id_karyawan) {
    return [
      {
        key: 1,
        id_karyawan: String(plan.id_karyawan),
        role: "Sales",
        is_primary: true,
      },
    ];
  }
  return [
    {
      key: 1,
      id_karyawan: "",
      role: "Sales",
      is_primary: true,
    },
  ];
};

function PlanForm({ plan }: { plan: Plan | null }) {
  const navigate = useNavigate();
  const create = useCreatePlan();
  const revise = useRevisePlan();
  const save = plan ? revise : create;

  const {
    data: marketAreas = [],
    isLoading: loadingAreas,
    isError: areasError,
  } = useMarketAreas();
  const {
    data: vehicles = [],
    isLoading: loadingVehicles,
    isError: vehiclesError,
  } = useVehicles();
  const {
    data: employees = [],
    isLoading: loadingEmployees,
    isError: employeesError,
  } = useEmployees();
  const {
    data: outlets = [],
    isLoading: loadingOutlets,
    isError: outletsError,
  } = useOutlets();

  const [errors, setErrors] = useState<FieldErrors>({});
  const [members, setMembers] = useState<MemberRow[]>(() => initialMembers(plan));
  const [detailRencana, setDetailRencana] = useState<PlanOutletPayload[]>(
    plan?.detailRencana.map(({ id_outlet, urutan }) => ({
      id_outlet,
      urutan,
    })) ?? [],
  );
  const loadingOptions =
    loadingAreas || loadingVehicles || loadingEmployees || loadingOutlets;
  const optionsError =
    areasError || vehiclesError || employeesError || outletsError;

  const updateMember = (
    key: number,
    field: "id_karyawan" | "role",
    value: string,
  ) => {
    setMembers((current) =>
      current.map((item) =>
        item.key === key ? { ...item, [field]: value } : item,
      ),
    );
  };

  const setPrimaryMember = (key: number) => {
    setMembers((current) =>
      current.map((item) => ({
        ...item,
        is_primary: item.key === key,
      })),
    );
  };

  const addMemberRow = () => {
    setMembers((current) => [
      ...current,
      {
        key: Date.now() + Math.random(),
        id_karyawan: "",
        role: current.length === 0 ? "Sales" : "Helper",
        is_primary: current.length === 0,
      },
    ]);
  };

  const removeMemberRow = (key: number) => {
    setMembers((current) => {
      const next = current.filter((item) => item.key !== key);
      if (next.length > 0 && !next.some((item) => item.is_primary)) {
        next[0].is_primary = true;
      }
      return next;
    });
  };

  function onSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setErrors({});
    const status = PLAN_STATUSES.find(
      (candidate) => candidate === text(fd, "status"),
    );

    if (members.length === 0) {
      toast.error("Plan harus memiliki minimal satu anggota tim.");
      return;
    }

    if (
      members.some(
        (m) =>
          !Number.isInteger(Number(m.id_karyawan)) ||
          Number(m.id_karyawan) <= 0 ||
          !m.role.trim(),
      )
    ) {
      toast.error("Lengkapi pilihan karyawan dan role untuk setiap anggota tim.");
      return;
    }

    const selectedEmployeeIds = members.map((m) => Number(m.id_karyawan));
    if (new Set(selectedEmployeeIds).size !== selectedEmployeeIds.length) {
      toast.error(
        "Satu karyawan tidak boleh terdaftar lebih dari satu kali dalam tim anggota.",
      );
      return;
    }

    const primaryCount = members.filter((m) => m.is_primary).length;
    if (primaryCount !== 1) {
      toast.error("Tentukan tepat satu anggota tim sebagai anggota Primary.");
      return;
    }

    if (
      detailRencana.some(
        ({ id_outlet, urutan }) =>
          !Number.isInteger(id_outlet) ||
          id_outlet < 1 ||
          !Number.isInteger(urutan) ||
          urutan < 1,
      )
    ) {
      toast.error("Pilih outlet dan urutan yang valid untuk setiap detail rencana.");
      return;
    }

    const anggotaPayload: PlanMemberPayload[] = members.map((m) => ({
      id_karyawan: Number(m.id_karyawan),
      role: m.role.trim(),
      is_primary: m.is_primary,
    }));

    const payload: PlanPayload = {
      anggota: anggotaPayload,
      id_kendaraan: num(fd, "id_kendaraan"),
      id_wilayah: num(fd, "id_wilayah"),
      tanggal: text(fd, "tanggal"),
      detailRencana: detailRencana.map(({ id_outlet, urutan }) => ({
        id_outlet,
        urutan,
      })),
      ...(plan && status ? { status } : {}),
    };

    const onSuccess = (saved: Plan) => {
      toast.success(plan ? "Revisi plan berhasil disimpan" : "Plan berhasil dibuat");
      navigate(`/plan/${saved.id_rencana}`, { replace: true });
    };
    const onError = (err: Error) => {
      setErrors(fieldErrors(err));
      toast.error(errorMessage(err));
    };

    if (plan)
      revise.mutate(
        { id_rencana: plan.id_rencana, ...payload },
        { onSuccess, onError },
      );
    else create.mutate(payload, { onSuccess, onError });
  }

  return (
    <form onSubmit={onSubmit} className="mx-auto grid max-w-4xl gap-6">
      <div>
        <h2 className="text-xl font-semibold">
          {plan
            ? `Edit Sales Kanvas Plan #${plan.id_rencana}`
            : "Buat Sales Kanvas Plan"}
        </h2>
      </div>

      <section className="grid gap-4 rounded-lg border p-4 sm:grid-cols-2">
        <FormField
          label="Kendaraan"
          htmlFor="id_kendaraan"
          required
          error={errors.id_kendaraan}
        >
          <SelectInput
            id="id_kendaraan"
            name="id_kendaraan"
            required
            disabled={loadingOptions || optionsError}
            placeholder="Pilih kendaraan…"
            options={vehicles.map((vehicle) => ({
              value: String(vehicle.id_kendaraan),
              label: `${vehicle.nomor_plat}${vehicle.jenis ? ` — ${vehicle.jenis}` : ""}`,
            }))}
            defaultValue={(
              plan?.id_kendaraan
            )?.toString()}
            aria-invalid={!!errors.id_kendaraan}
          />
        </FormField>

        <FormField
          label="Wilayah"
          htmlFor="id_wilayah"
          required
          error={errors.id_wilayah}
        >
          <SelectInput
            id="id_wilayah"
            name="id_wilayah"
            required
            disabled={loadingOptions || optionsError}
            placeholder="Pilih wilayah…"
            options={marketAreas.map((area) => ({
              value: String(area.id_wilayah),
              label: area.nama_wilayah,
            }))}
            defaultValue={(
              plan?.id_wilayah
            )?.toString()}
            aria-invalid={!!errors.id_wilayah}
          />
        </FormField>

        <FormField
          label="Tanggal"
          htmlFor="tanggal"
          required
          error={errors.tanggal}
        >
          <Input
            id="tanggal"
            name="tanggal"
            type="date"
            required
            defaultValue={toDateInput(plan?.tanggal) || today()}
            aria-invalid={!!errors.tanggal}
          />
        </FormField>

        {plan && (
          <FormField
            label="Status"
            htmlFor="status"
            error={errors.status}
          >
            <SelectInput
              id="status"
              name="status"
              options={PLAN_STATUSES.map((status) => ({
                value: status,
                label: status,
              }))}
              defaultValue={plan.status}
              aria-invalid={!!errors.status}
            />
          </FormField>
        )}
      </section>

      <fieldset className="grid gap-3 rounded-lg border p-4">
        <legend className="px-1 text-sm font-medium">Tim Anggota Plan</legend>
        {members.map((member, index) => {
          const selectedOtherIds = members
            .filter((m) => m.key !== member.key && m.id_karyawan)
            .map((m) => m.id_karyawan);
          const availableEmployees = employees.filter(
            (emp) => !selectedOtherIds.includes(String(emp.id_karyawan)),
          );

          return (
            <div
              key={member.key}
              className="grid gap-3 rounded-md border p-3 sm:grid-cols-[1fr_12rem_auto_auto] sm:items-end"
            >
              <FormField
                label={`Anggota ${index + 1}`}
                htmlFor={`member-emp-${member.key}`}
                required
              >
                <SelectInput
                  id={`member-emp-${member.key}`}
                  value={member.id_karyawan}
                  onValueChange={(val) =>
                    updateMember(member.key, "id_karyawan", val)
                  }
                  required
                  disabled={loadingOptions || optionsError}
                  placeholder="Pilih karyawan…"
                  options={availableEmployees.map((emp) => ({
                    value: String(emp.id_karyawan),
                    label: emp.nama,
                  }))}
                />
              </FormField>

              <FormField
                label="Role"
                htmlFor={`member-role-${member.key}`}
                required
              >
                <Input
                  id={`member-role-${member.key}`}
                  type="text"
                  placeholder="Sales / Sopir / Helper"
                  required
                  value={member.role}
                  onChange={(e) =>
                    updateMember(member.key, "role", e.target.value)
                  }
                />
              </FormField>

              <div className="flex flex-col justify-end gap-1.5 pb-2">
                <span className="text-xs text-muted-foreground">Primary</span>
                <label className="flex items-center gap-1.5 text-sm font-medium cursor-pointer">
                  <input
                    type="radio"
                    name="primary_member_selection"
                    checked={member.is_primary}
                    onChange={() => setPrimaryMember(member.key)}
                    className="size-4 accent-primary"
                  />
                  <UserCheck className="size-4 text-primary" />
                </label>
              </div>

              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label={`Hapus anggota ${index + 1}`}
                disabled={members.length === 1}
                onClick={() => removeMemberRow(member.key)}
              >
                <Trash2 />
              </Button>
            </div>
          );
        })}

        <Button
          type="button"
          variant="outline"
          className="w-fit"
          onClick={addMemberRow}
        >
          <Plus /> Tambah Anggota
        </Button>
      </fieldset>

      <PlanDetailRencanaFields
        rows={detailRencana}
        onChange={setDetailRencana}
        outlets={outlets}
        disabled={loadingOptions || optionsError}
      />
      {optionsError && (
        <p className="-mt-4 text-sm text-destructive">
          Gagal memuat pilihan karyawan, kendaraan, wilayah, atau outlet. Coba
          muat ulang halaman.
        </p>
      )}
      {errors.detailRencana && (
        <p className="-mt-4 text-sm text-destructive">{errors.detailRencana}</p>
      )}

      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          nativeButton={false}
          render={
            <Link to={plan ? `/plan/${plan.id_rencana}` : "/plan"} />
          }
        >
          Batal
        </Button>
        <Button
          type="submit"
          disabled={save.isPending || loadingOptions || optionsError}
        >
          {save.isPending ? "Menyimpan…" : plan ? "Simpan Revisi" : "Simpan"}
        </Button>
      </div>
    </form>
  );
}
