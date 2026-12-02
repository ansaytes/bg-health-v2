// Standalone employee sync script — runs in GitHub Actions (no Vercel timeout limit)
// Usage: GOOGLE_SHEETS_CSV_URL=... SUPABASE_URL=... SUPABASE_SERVICE_KEY=... ENCRYPTION_KEY=... node sync-employees.mjs

import { encryptEmployee } from './lib/encryption.mjs';
import {
  clearDuplicateNationalIdHashes,
  selectStaleEmployeeIds,
  selectStaleNationalIdConflictIds,
} from './lib/employee-reconciliation.mjs';
import {
  assertMinimumEligibleEmployees,
  parseCSV,
  resolveColumnIndexes,
} from './lib/employee-csv.mjs';
import { parseSpreadsheetDate } from './lib/spreadsheet-date.mjs';
import { summarizeSupabaseError } from './lib/supabase-error.mjs';

const CSV_URL = process.env.GOOGLE_SHEETS_CSV_URL;
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!CSV_URL || !SUPABASE_URL || !SUPABASE_KEY) {
  console.error('Missing env vars: GOOGLE_SHEETS_CSV_URL, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY;
if (!ENCRYPTION_KEY || !/^[\da-f]{64}$/i.test(ENCRYPTION_KEY)) {
  console.error('Missing or invalid ENCRYPTION_KEY (must be 32-byte hex = 64 chars). Generate with: openssl rand -hex 32');
  process.exit(1);
}

const MIN_ELIGIBLE_EMPLOYEES = Number(process.env.MIN_ELIGIBLE_EMPLOYEES || 0);
if (!Number.isSafeInteger(MIN_ELIGIBLE_EMPLOYEES) || MIN_ELIGIBLE_EMPLOYEES < 0) {
  console.error('MIN_ELIGIBLE_EMPLOYEES must be a non-negative integer.');
  process.exit(1);
}

const DATE_COLUMNS = new Set(['tanggal_pkwt', 'tanggal_resign', 'birth_date']);

function sanitizeValue(val) {
  if (!val || !val.trim()) return null;
  const s = val.trim();
  if (['-', '#n/a', '#value!', '#ref!', '0'].includes(s.toLowerCase())) return null;
  return s || null;
}

function mapRow(row, columnIndexes) {
  const emp = {};
  for (const [dbCol, colIdx] of Object.entries(columnIndexes)) {
    const val = row[colIdx] || '';
    if (DATE_COLUMNS.has(dbCol)) {
      emp[dbCol] = parseSpreadsheetDate(val);
    } else if (dbCol === 'age') {
      const n = parseInt(val, 10);
      emp[dbCol] = isNaN(n) || n < 0 || n > 150 ? null : n;
    } else if (dbCol === 'nik') {
      const s = val.trim();
      if (!s || s === 'xxx' || s.startsWith('-') || !/^[A-Za-z0-9]+$/.test(s)) {
        return null;
      }
      emp[dbCol] = s;
    } else {
      emp[dbCol] = sanitizeValue(val);
    }
  }
  // Encrypt sensitive fields (NIK, national_id, phone, etc.) before insert
  return encryptEmployee(emp);
}

function isEligibleEmployee(employee) {
  const division = String(employee.division || '').trim().toLowerCase();
  const status = String(employee.employment_status || '').trim().toLowerCase();
  // Kolom K spreadsheet (index 10) = "Status Karyawan": hanya "PKWT" atau "Permanen".
  const empStatus = String(employee.employee_status || '').trim().toLowerCase();

  // More flexible matching - allow variations
  const isMining = division === 'mining' || division.includes('mining');
  const isActive = status === 'aktif' || status === 'active';
  const isEligibleContract = empStatus === 'pkwt' || empStatus === 'permanen';

  return isMining && isActive && isEligibleContract;
}

async function assertSuccessfulResponse(res, operation) {
  if (res.ok) return;
  const body = await res.text();
  throw new Error(`${operation} ${summarizeSupabaseError(res.status, body)}.`);
}

async function upsertBatch(batch) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/employees?on_conflict=nik_hash&select=id`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'apikey': SUPABASE_KEY,
      'Authorization': `Bearer ${SUPABASE_KEY}`,
      'Prefer': 'resolution=merge-duplicates,return=representation',
    },
    body: JSON.stringify(batch),
  });
  await assertSuccessfulResponse(res, 'Supabase batch upsert failed with');
  const rows = await res.json();
  if (!Array.isArray(rows) || rows.length !== batch.length) {
    throw new Error(`Supabase confirmed ${Array.isArray(rows) ? rows.length : 0} of ${batch.length} employee upserts.`);
  }
  return rows.length;
}

async function upsertSingle(emp) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/employees?on_conflict=nik_hash&select=id`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'apikey': SUPABASE_KEY,
      'Authorization': `Bearer ${SUPABASE_KEY}`,
      'Prefer': 'resolution=merge-duplicates,return=representation',
    },
    body: JSON.stringify(emp),
  });
  await assertSuccessfulResponse(res, 'Supabase employee upsert failed with');
  const rows = await res.json();
  if (!Array.isArray(rows) || rows.length !== 1) {
    throw new Error(`Supabase confirmed ${Array.isArray(rows) ? rows.length : 0} of 1 employee upsert.`);
  }
  return rows.length;
}

async function fetchExistingEmployees() {
  const pageSize = 1000;
  const employees = [];

  for (let offset = 0; ; offset += pageSize) {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/employees?select=id,nik_hash,national_id_hash&order=id.asc`,
      {
        headers: {
          'apikey': SUPABASE_KEY,
          'Authorization': `Bearer ${SUPABASE_KEY}`,
          'Range-Unit': 'items',
          'Range': `${offset}-${offset + pageSize - 1}`,
        },
      },
    );
    if (!res.ok) {
      throw new Error(`Supabase employee read failed with status ${res.status}.`);
    }

    const page = await res.json();
    if (!Array.isArray(page) || page.some(employee =>
      !employee ||
      typeof employee.id !== 'string' ||
      !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(employee.id) ||
      (employee.nik_hash !== null && typeof employee.nik_hash !== 'string') ||
      (employee.national_id_hash !== null && typeof employee.national_id_hash !== 'string')
    )) {
      throw new Error('Supabase returned an invalid employee page; cleanup was aborted.');
    }

    employees.push(...page);
    if (page.length < pageSize) break;
  }

  return employees;
}

async function deleteEmployees(ids) {
  const batchSize = 100;
  let deleted = 0;

  for (let i = 0; i < ids.length; i += batchSize) {
    const batch = ids.slice(i, i + batchSize);
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/employees?id=in.(${batch.join(',')})`,
      {
        method: 'DELETE',
        headers: {
          'apikey': SUPABASE_KEY,
          'Authorization': `Bearer ${SUPABASE_KEY}`,
          'Prefer': 'return=minimal',
        },
      },
    );
    if (!res.ok) {
      throw new Error(`Supabase employee cleanup failed with status ${res.status}.`);
    }
    deleted += batch.length;
  }

  return deleted;
}

async function reconcileEmployees(eligibleEmployees) {
  const existingEmployees = await fetchExistingEmployees();
  const existingHashes = new Set(existingEmployees.map(employee => employee.nik_hash).filter(Boolean));
  const expectedHashes = new Set(eligibleEmployees.map(employee => employee.nik_hash));
  const missingCount = [...expectedHashes].filter(hash => !existingHashes.has(hash)).length;
  if (missingCount > 0) {
    throw new Error(`${missingCount} eligible employee(s) are missing after upsert; stale cleanup was skipped.`);
  }
  console.log(`Verified ${expectedHashes.size} eligible employees in Supabase.`);

  const staleIds = selectStaleEmployeeIds(
    existingEmployees,
    eligibleEmployees.map(employee => employee.nik_hash),
  );

  if (staleIds.length === 0) return 0;
  return deleteEmployees(staleIds);
}

async function main() {
  const start = Date.now();
  let upserted = 0;
  let errors = 0;
  console.log('Fetching CSV from Google Sheets...');

  const csvRes = await fetch(CSV_URL, { cache: 'no-store' });
  if (!csvRes.ok) throw new Error(`CSV fetch failed: ${csvRes.status}`);
  const csvText = await csvRes.text();
  console.log(`Fetched ${Buffer.byteLength(csvText, 'utf8')} CSV bytes from ${new URL(CSV_URL).host}`);
  const rows = parseCSV(csvText);
  if (rows.length < 2) {
    throw new Error('CSV contains no employee data rows; refusing employee cleanup.');
  }
  const columnIndexes = resolveColumnIndexes(rows[0]);
  console.log(`Validated CSV headers; mapped ${Object.keys(columnIndexes).length} columns`);
  console.log(`Parsed ${rows.length - 1} data rows`);

  const sourceRows = rows.slice(1).map((row, index) => ({
    employee: mapRow(row, columnIndexes),
    csvRow: index + 2,
  }));
  const validRows = sourceRows.filter(row => row.employee !== null);
  const validEmployees = validRows.map(row => row.employee);
  const eligibleRows = validRows.filter(row => isEligibleEmployee(row.employee));
  const employees = eligibleRows.map(row => row.employee);
  if (validEmployees.length === 0) {
    throw new Error('CSV contains no valid employee NIKs; refusing employee cleanup.');
  }
  if (employees.some(employee => typeof employee.nik_hash !== 'string' || !employee.nik_hash)) {
    throw new Error('Eligible employees are missing NIK hashes; refusing employee cleanup.');
  }
  const skipped = sourceRows.length - validEmployees.length;
  const filteredByCriteria = validEmployees.length - employees.length;

  console.log(`Total rows: ${rows.length - 1}`);
  console.log(`Valid employees: ${validEmployees.length}`);
  console.log(`Eligible employees: ${employees.length} (skipped ${skipped} invalid rows, filtered ${filteredByCriteria} non-Mining/non-Aktif rows)`);
  assertMinimumEligibleEmployees(employees.length, MIN_ELIGIBLE_EMPLOYEES);

  const duplicateNationalIdGroups = clearDuplicateNationalIdHashes(eligibleRows);
  for (const csvRows of duplicateNationalIdGroups) {
    console.warn(
      `Eligible CSV rows ${csvRows.join(', ')} share a national ID; keeping their employee records and disabling NID lookup for these rows.`,
    );
  }

  const existingEmployees = await fetchExistingEmployees();
  const conflictingStaleIds = selectStaleNationalIdConflictIds(existingEmployees, eligibleRows);
  let predeleted = 0;
  if (conflictingStaleIds.length > 0) {
    console.log(`Removing ${conflictingStaleIds.length} stale employees that block eligible national IDs...`);
    predeleted = await deleteEmployees(conflictingStaleIds);
  }

  const BATCH = 500;

  for (let i = 0; i < employees.length; i += BATCH) {
    const batch = employees.slice(i, i + BATCH);
    const batchNum = Math.floor(i / BATCH) + 1;
    try {
      const count = await upsertBatch(batch);
      upserted += count;
      console.log(`  Batch ${batchNum}: +${count} rows`);
    } catch (err) {
      console.error(`  Batch ${batchNum} (500) failed: ${err.message}`);
      // Fallback: sub-batches of 50
      for (let j = 0; j < batch.length; j += 50) {
        const sub = batch.slice(j, j + 50);
        try {
          const count = await upsertBatch(sub);
          upserted += count;
        } catch (subErr) {
          console.error(`    Sub@${i+j} (50) failed: ${subErr.message}`);
          // Last resort: one-by-one
          for (let k = 0; k < sub.length; k++) {
            try {
              await upsertSingle(sub[k]);
              upserted++;
            } catch (singleErr) {
              errors++;
              console.error(`      CSV row ${eligibleRows[i + j + k].csvRow} upsert failed: ${singleErr.message}`);
            }
          }
        }
      }
    }
  }

  if (errors > 0) {
    throw new Error(`${errors} employee upsert(s) failed; cleanup was skipped.`);
  }

  const deleted = predeleted + await reconcileEmployees(employees);
  const duration = ((Date.now() - start) / 1000).toFixed(1);
  console.log(`\nDone: ${upserted} upserted, ${deleted} stale employees deleted, ${skipped} skipped, ${duration}s`);
}

main().catch(err => {
  console.error('Sync failed:', err.message);
  process.exit(1);
});
