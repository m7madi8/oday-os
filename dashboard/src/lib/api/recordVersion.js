/** Fail closed if a canonical editor is talking to an older backend. */
export function withRecordVersion(body, version) {
  if (typeof version !== 'string' || !/^[a-f0-9]{64}$/.test(version)) {
    throw new Error('تعذر التحقق من نسخة السجل. حدّث الصفحة أو افتح السجل من جديد.');
  }
  return { ...body, expected_record_version: version };
}

/** Invoice Ninja treats contacts as a replacement list. Never drop secondary contacts. */
export function editPrimaryContact(existing, primaryId, fields) {
  const rows = Array.isArray(existing) ? existing : [];
  if (!rows.length) return [{ ...fields, is_primary: true }];
  const selected = rows.find((row) => row.id === primaryId) || rows[0];
  return rows.map((row) => ({
    id: row.id,
    is_primary: row.id === selected.id,
    send_email: row.send_email,
    cc_only: row.cc_only,
    ...(row.id === selected.id ? fields : {}),
  }));
}
