/** Collect the records for views that filter and count an entire catalog. */
export async function collectPages<T extends { id: string }>(
  request: (page: number) => Promise<{ items: T[]; totalPages: number }>
): Promise<T[]> {
  const first = await request(1);
  const records = new Map(first.items.map((item) => [item.id, item]));
  for (let page = 2; page <= first.totalPages; page++) {
    const { items } = await request(page);
    for (const item of items) records.set(item.id, item);
  }
  return [...records.values()];
}
