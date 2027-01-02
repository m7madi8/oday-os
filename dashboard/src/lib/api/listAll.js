export async function collectAllPages(loader, params = {}) {
  const perPage = Number(params.per_page) || 200;
  const rows = [];
  let last = null;

  for (let page = 1; page <= 100; page += 1) {
    last = await loader({ ...params, page, per_page: perPage });
    const chunk = Array.isArray(last?.data) ? last.data : [];
    rows.push(...chunk);
    const total = Number(last?.meta?.pagination?.total);
    if (!chunk.length) break;
    if (Number.isFinite(total) && rows.length >= total) break;
    if (chunk.length < perPage) break;
  }

  return { ...(last || {}), data: rows };
}
