export function summarizeSupabaseError(status, responseBody) {
  let payload;
  try {
    payload = JSON.parse(responseBody);
  } catch {
    return `status ${status}: unstructured database error`;
  }

  const code = typeof payload.code === 'string' ? payload.code : '';
  const statusText = `status ${status}${code ? ` (${code})` : ''}`;

  if (code === '23505') {
    const message = typeof payload.message === 'string' ? payload.message : '';
    const constraint = message.match(/unique constraint "([a-z\d_]+)"/i)?.[1];
    return `${statusText}: unique constraint conflict${constraint ? ` on ${constraint}` : ''}`;
  }

  const reasons = {
    '22007': 'invalid date/time value',
    '22008': 'date/time value out of range',
    '22P02': 'invalid value format for a database column',
    '22001': 'value exceeds a column length limit',
    '23502': 'required database column is null',
    '23503': 'foreign key constraint conflict',
    '23514': 'database check constraint failed',
    'PGRST102': 'bulk JSON body is invalid or rows have inconsistent columns',
    'PGRST204': 'database schema cache/column mismatch',
  };

  return `${statusText}: ${reasons[code] || 'database rejected the row'}`;
}
