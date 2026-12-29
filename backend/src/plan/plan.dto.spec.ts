import { CreatePlanDto } from './plan.dto';

describe('CreatePlanDto', () => {
  const validPlan = {
    anggota: [
      { id_karyawan: 1, role: 'SALES' },
      { id_karyawan: 2, role: 'DRIVER / ROUTE LEAD' },
    ],
    id_kendaraan: 2,
    id_wilayah: 3,
    tanggal: '2026-10-27',
  };

  it('accepts multiple employees with arbitrary non-empty roles', () => {
    expect(CreatePlanDto.schema.safeParse(validPlan).success).toBe(true);
  });

  it('requires a non-empty role for every new member', () => {
    expect(
      CreatePlanDto.schema.safeParse({
        ...validPlan,
        anggota: [{ id_karyawan: 1, role: '  ' }],
      }).success,
    ).toBe(false);
  });

  it('rejects duplicate employees in the member list', () => {
    expect(
      CreatePlanDto.schema.safeParse({
        ...validPlan,
        anggota: [
          { id_karyawan: 1, role: 'SALES' },
          { id_karyawan: 1, role: 'HELPER' },
        ],
      }).success,
    ).toBe(false);
  });

  it('accepts an explicitly selected primary member', () => {
    expect(
      CreatePlanDto.schema.safeParse({
        ...validPlan,
        anggota: [
          { id_karyawan: 1, role: 'SALES' },
          { id_karyawan: 2, role: 'DRIVER', is_primary: true },
        ],
      }).success,
    ).toBe(true);
  });
});
