type StokGudangKey = {
  id_gudang: number;
  id_batch: number;
};

export function sortByStokGudangKey<T extends StokGudangKey>(
  items: readonly T[],
): T[] {
  return [...items].sort(
    (left, right) =>
      left.id_gudang - right.id_gudang || left.id_batch - right.id_batch,
  );
}
