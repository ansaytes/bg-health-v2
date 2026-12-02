// Mencetak patch kolom MCU ke stdout agar tidak membuat file schema kedua.
//
// Tinjau output lalu gabungkan perubahan yang diperlukan ke Database/Schema.sql.
//
//   node scripts/tulis-sql-kolom-mcu.mjs
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));

const sql = execFileSync(process.execPath, [join(here, 'gen-mcu-columns-sql.mjs')], {
  encoding: 'utf8',
});

process.stdout.write(sql);
