const CSV_COLUMNS = [
  ['NIK', 'nik'],
  ['Nama', 'nama'],
  ['Gender', 'gender'],
  ['Department', 'department'],
  ['Division', 'division'],
  ['USER', 'client'],
  ['Level Golongan', 'level_golongan'],
  ['Job Position', 'job_position'],
  ['Tanggal PKWT', 'tanggal_pkwt'],
  ['Masa Kerja', 'masa_kerja'],
  ['Employee Status', 'employee_status'],
  ['Employment Status', 'employment_status'],
  ['Tanggal Resign/PHK', 'tanggal_resign'],
  ['National ID', 'national_id'],
  ['Phone Number', 'phone_number'],
  ['Place of Birth', 'place_of_birth'],
  ['Birth Date', 'birth_date'],
  ['Age', 'age'],
  ['Last Education', 'last_education'],
  ['Place of Hire', 'place_of_hire'],
  ['Site Name', 'site_name'],
  ['Address', 'address'],
  ['Religion', 'religion'],
  ['Area', 'area'],
];

const REQUIRED_COLUMNS = ['nik', 'nama', 'division', 'employee_status', 'employment_status'];

function normalizeHeader(value) {
  return String(value ?? '')
    .replace(/^\uFEFF/, '')
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

export function resolveColumnIndexes(headers) {
  if (!Array.isArray(headers)) {
    throw new Error('CSV header row is missing.');
  }

  const headerIndexes = new Map();
  headers.forEach((header, index) => {
    const key = normalizeHeader(header);
    if (!key) return;
    if (headerIndexes.has(key)) {
      throw new Error(`CSV contains a duplicate column header: ${String(header).trim()}.`);
    }
    headerIndexes.set(key, index);
  });

  const columnIndexes = {};
  for (const [header, field] of CSV_COLUMNS) {
    const index = headerIndexes.get(normalizeHeader(header));
    if (index !== undefined) columnIndexes[field] = index;
  }

  const missing = REQUIRED_COLUMNS.filter((field) => columnIndexes[field] === undefined);
  if (missing.length > 0) {
    throw new Error(`CSV is missing required columns: ${missing.join(', ')}.`);
  }

  return columnIndexes;
}

export function assertMinimumEligibleEmployees(actualCount, minimumCount) {
  if (!Number.isSafeInteger(actualCount) || actualCount < 0) {
    throw new Error('Eligible employee count must be a non-negative integer.');
  }
  if (!Number.isSafeInteger(minimumCount) || minimumCount < 0) {
    throw new Error('Minimum eligible employee count must be a non-negative integer.');
  }
  if (actualCount < minimumCount) {
    throw new Error(
      `CSV contains ${actualCount} eligible employees; expected at least ${minimumCount}. Refusing to sync incomplete data or run cleanup.`,
    );
  }
}

export function parseCSV(text) {
  if (typeof text !== 'string') {
    throw new Error('CSV content must be text.');
  }

  const csv = text.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  let afterQuote = false;

  const finishRow = () => {
    row.push(field.trim());
    field = '';
    if (row.length > 1 || (row.length === 1 && row[0] !== '')) rows.push(row);
    row = [];
    afterQuote = false;
  };

  for (let i = 0; i < csv.length; i += 1) {
    const char = csv[i];
    if (inQuotes) {
      if (char === '"') {
        if (csv[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
          afterQuote = true;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (afterQuote) {
      if (char === ',') {
        row.push(field.trim());
        field = '';
        afterQuote = false;
      } else if (char === '\n' || char === '\r') {
        finishRow();
        if (char === '\r' && csv[i + 1] === '\n') i += 1;
      } else if (char !== ' ' && char !== '\t') {
        throw new Error(`Unexpected character after a quoted CSV field at offset ${i}.`);
      }
      continue;
    }

    if (char === '"') {
      if (field.trim() !== '') {
        throw new Error(`Unexpected quote inside an unquoted CSV field at offset ${i}.`);
      }
      field = '';
      inQuotes = true;
    } else if (char === ',') {
      row.push(field.trim());
      field = '';
    } else if (char === '\n' || char === '\r') {
      finishRow();
      if (char === '\r' && csv[i + 1] === '\n') i += 1;
    } else {
      field += char;
    }
  }

  if (inQuotes) {
    throw new Error('CSV ends inside a quoted field; refusing to sync incomplete rows.');
  }

  row.push(field.trim());
  if (row.length > 1 || (row.length === 1 && row[0] !== '')) rows.push(row);
  return rows;
}
