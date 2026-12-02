export function selectStaleEmployeeIds(existingEmployees, eligibleNikHashes) {
  const eligibleHashes = new Set(eligibleNikHashes);

  return existingEmployees
    .filter(employee => !eligibleHashes.has(employee.nik_hash))
    .map(employee => employee.id);
}

export function selectStaleNationalIdConflictIds(existingEmployees, eligibleRows) {
  const eligibleNikHashes = new Set(eligibleRows.map(row => row.employee.nik_hash));
  const incomingByNationalIdHash = new Map();

  for (const row of eligibleRows) {
    const nationalIdHash = row.employee.national_id_hash;
    if (!nationalIdHash) continue;

    const existingInput = incomingByNationalIdHash.get(nationalIdHash);
    if (existingInput && existingInput.employee.nik_hash !== row.employee.nik_hash) {
      throw new Error(
        `CSV rows ${existingInput.csvRow} and ${row.csvRow} share a national ID; only one employee per national ID can be synced.`,
      );
    }
    incomingByNationalIdHash.set(nationalIdHash, row);
  }

  const staleIds = new Set();
  for (const [nationalIdHash, row] of incomingByNationalIdHash) {
    for (const existing of existingEmployees) {
      if (
        existing.national_id_hash !== nationalIdHash ||
        existing.nik_hash === row.employee.nik_hash
      ) {
        continue;
      }
      if (eligibleNikHashes.has(existing.nik_hash)) {
        throw new Error(
          `CSV row ${row.csvRow} conflicts with another eligible employee on the unique national ID constraint.`,
        );
      }
      staleIds.add(existing.id);
    }
  }

  return [...staleIds];
}

export function clearDuplicateNationalIdHashes(eligibleRows) {
  const rowsByHash = new Map();

  for (const row of eligibleRows) {
    const nationalIdHash = row.employee.national_id_hash;
    if (!nationalIdHash) continue;

    const rows = rowsByHash.get(nationalIdHash) || [];
    rows.push(row);
    rowsByHash.set(nationalIdHash, rows);
  }

  const duplicateGroups = [];
  for (const rows of rowsByHash.values()) {
    if (rows.length < 2) continue;
    for (const row of rows) {
      row.employee.national_id_hash = null;
    }
    duplicateGroups.push(rows.map(row => row.csvRow));
  }

  return duplicateGroups;
}
