const GARBAGE_VALUES = new Set([
  '-', 'xxxx', 'xxxxx', '#n/a', '#value!', '0',
  'double data', 'double nik', 'nik double',
  'tgl blm tentu', 'pengajuan di email',
  'tidak perlu dinonaktifkan bpjsnya (rehire)',
  'rehire',
]);

function toIsoDate(year, month, day) {
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

  if (year < 1 || month < 1 || month > 12 || day < 1 || day > daysInMonth[month - 1]) {
    return null;
  }

  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function parseSpreadsheetDate(value) {
  if (!value || !value.trim()) return null;
  const normalized = value.trim().toLowerCase();
  if (GARBAGE_VALUES.has(normalized)) return null;

  const isoDate = normalized.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoDate) {
    return toIsoDate(Number(isoDate[1]), Number(isoDate[2]), Number(isoDate[3]));
  }

  const slashDate = normalized.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})$/);
  if (!slashDate) return null;

  const day = Number(slashDate[1]);
  const month = Number(slashDate[2]);
  let year = Number(slashDate[3]);
  if (slashDate[3].length === 2) {
    year += year <= 30 ? 2000 : 1900;
  }

  return toIsoDate(year, month, day);
}
