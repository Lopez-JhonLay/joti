import type { Doc } from '../convex/_generated/dataModel';

export const CSV_HEADER =
  '\uFEFF' +
  [
    'Date',
    'Company',
    'Project',
    'Task',
    'What I Did',
    'Who It Helped',
    'Company Impact',
    'Impact Categories',
    'Impact Status',
    'Impact Metrics',
    'Notes and Praise',
    'Entry Status',
  ]
    .map(csvCell)
    .join(',') +
  '\r\n';

export function csvCell(value: string) {
  // Quote every field and neutralize spreadsheet formulas, including those
  // hidden behind whitespace/control characters. Preserve the original text.
  const safe =
    /^[\s\u0000-\u001f]*[=+@-]/u.test(value) || /^[\t\r\n]/u.test(value)
      ? `'${value}`
      : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function entryCsvRow(
  entry: Doc<'entries'>,
  company: string,
  project: string,
) {
  return (
    [
      entry.date ?? '',
      company,
      project,
      entry.task ?? '',
      entry.whatIDid ?? '',
      entry.whoItHelped ?? '',
      entry.companyImpact ?? '',
      entry.impactCategories.join('; '),
      entry.impactStatus.replace(/_/g, ' '),
      entry.impactMetrics ?? '',
      entry.notesAndPraise ?? '',
      entry.status,
    ]
      .map(csvCell)
      .join(',') + '\r\n'
  );
}
