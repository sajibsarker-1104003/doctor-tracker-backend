/** Escape one CSV cell. Cells starting with = + - @ are prefixed with ' to block spreadsheet formula injection. */
function cell(value: unknown): string {
  if (value === null || value === undefined) return '';
  let s = value instanceof Date ? value.toISOString() : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv<T extends object>(rows: T[], columns: { key: string; header: string }[]): string {
  const head = columns.map((c) => cell(c.header)).join(',');
  const body = rows.map((r) =>
    columns.map((c) => cell((r as Record<string, unknown>)[c.key])).join(','),
  );
  // BOM so Excel opens UTF-8 (Bangla names) correctly
  return '\uFEFF' + [head, ...body].join('\r\n');
}
