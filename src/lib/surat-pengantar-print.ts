import {
  formatDokterRujukan,
  type MasterFaskesMcu,
  type MasterKategoriMcu,
  type SuratPengantarBatchItem,
  type SuratPengantarItem,
} from './surat-pengantar';

function esc(s: string | null | undefined): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function fmtTanggal(v: string | null | undefined): string {
  if (!v) return '-';
  const d = new Date(`${String(v).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return String(v);
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' });
}

export function buildSinglePrintHtml(
  item: SuratPengantarItem,
  qrDataUrl: string,
  kategori?: MasterKategoriMcu | null,
  faskes?: MasterFaskesMcu | null,
): string {
  const isFollowUpLayout =
    Boolean(kategori?.butuh_dokter_rujukan) &&
    !Boolean(faskes?.pakai_template_paket_untuk_followup);
  const jenisLabel = kategori?.nama_label || item.jenis_pengantar;
  const noSurat = item.no_surat || '(DRAFT - BELUM TERBIT)';
  const tglSurat = fmtTanggal(item.qshe_at || item.created_at);
  const dokterTeks = formatDokterRujukan(item.dokter_rujukan || []);
  const qrImgHtml = qrDataUrl
    ? `<img src="${qrDataUrl}" alt="QR Verifikasi" style="width:76px;height:76px;display:block;margin:4px 0;" />`
    : `<div style="width:76px;height:76px;border:1px dashed #999;display:flex;align-items:center;justify-content:center;font-size:8px;margin:4px 0;">QR</div>`;

  if (isFollowUpLayout) {
    return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>Surat Follow Up MCU - ${esc(item.nama)}</title>
  <style>
    @page { size: A4 landscape; margin: 10mm; }
    * { box-sizing: border-box; }
    body { font-family: Arial, Helvetica, sans-serif; color: #111; margin: 0; font-size: 10.5px; line-height: 1.45; }
    .top-bar { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #111; padding-bottom: 5px; }
    .top-brand { font-size: 10px; font-weight: 800; letter-spacing: 0.03em; }
    .top-title { font-size: 12px; font-weight: 800; text-transform: uppercase; }
    .two-col { display: grid; grid-template-columns: 1fr 1fr; border: 1.5px solid #111; border-top: none; min-height: 172mm; }
    .col-left { padding: 10px 14px; border-right: 1.5px solid #111; display: flex; flex-direction: column; justify-content: space-between; }
    .col-right { padding: 10px 14px; display: flex; flex-direction: column; justify-content: space-between; }
    .col-head { font-size: 11px; font-weight: 800; text-transform: uppercase; text-align: center; margin-bottom: 10px; }
    .meta-table, .right-meta { width: 100%; border-collapse: collapse; margin: 6px 0 8px; font-size: 10px; }
    .meta-table td, .right-meta td { padding: 2px 4px; vertical-align: top; }
    .meta-table td.lbl { width: 132px; color: #222; }
    .lines-section { margin-bottom: 12px; }
    .lines-label { font-weight: 700; font-size: 10.5px; margin-bottom: 6px; }
    .dot-line { border-bottom: 1.2px dotted #333; height: 18px; width: 100%; }
    .chk-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 8px; }
    .chk-box { border: 1.2px solid #222; padding: 5px 6px; text-align: center; font-style: italic; font-weight: 700; font-size: 10px; display: flex; align-items: center; justify-content: center; gap: 6px; }
    .sq { display: inline-block; width: 11px; height: 11px; border: 1.2px solid #111; }
    @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
  </style>
</head>
<body>
  <div class="top-bar">
    <div class="top-brand">PT BAGONG DEKAKA MAKMUR</div>
    <div class="top-title">Surat Pengantar Follow Up MCU</div>
    <div style="font-size:10px;font-weight:700;">${esc(noSurat)}</div>
  </div>
  <div class="two-col">
    <div class="col-left">
      <div>
        <div class="col-head">SURAT PENGANTAR PEMERIKSAAN LANJUTAN</div>
        <p style="margin:0 0 6px;">Kepada Yth,<br/><strong>${esc(dokterTeks || 'Dokter / Tim Medis')}</strong><br/>${esc(item.faskes_tujuan)}<br/><span style="font-size:9.5px;color:#444;">${esc(item.alamat_faskes)}</span></p>
        <p style="margin:6px 0;">${esc(item.paragraf_pendukung)}</p>
        <table class="meta-table">
          <tr><td class="lbl">Nama</td><td>: <strong>${esc(item.nama)}</strong></td></tr>
          <tr><td class="lbl">NIK Karyawan / KTP</td><td>: ${esc(item.nik_karyawan || item.nik_ktp || '-')}</td></tr>
          <tr><td class="lbl">Jenis Kelamin / Usia</td><td>: ${esc(item.jenis_kelamin || '-')} / ${item.usia ? `${item.usia} Th` : '-'}</td></tr>
          <tr><td class="lbl">Jabatan / Site</td><td>: ${esc(item.jabatan || '-')} / ${esc(item.site)}</td></tr>
          <tr><td class="lbl">Tanggal Rencana</td><td>: ${esc(fmtTanggal(item.tanggal_rencana))}</td></tr>
          <tr><td class="lbl">Pembayaran</td><td>: ${esc(item.metode_pembayaran)}</td></tr>
          <tr><td class="lbl">Temuan Abnormal</td><td>: <strong>${esc(item.parameter_abnormal || '-')}</strong></td></tr>
          ${item.parameter_tambahan ? `<tr><td class="lbl">Pemeriksaan Tambahan</td><td>: ${esc(item.parameter_tambahan)}</td></tr>` : ''}
        </table>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:8px;">
        <div>
          <div style="font-size:8.5px;color:#555;">Verifikasi Digital QR:</div>
          ${qrImgHtml}
        </div>
        <div style="text-align:right;font-size:9.5px;">
          <div>${esc(tglSurat)}</div>
          <div style="font-weight:700;margin-top:2px;">QSHE Medic PT BDM</div>
          <div style="margin-top:18px;font-weight:700;">${esc(item.qshe_by_name || 'Menunggu Pengesahan')}</div>
        </div>
      </div>
    </div>
    <div class="col-right">
      <div>
        <div class="col-head">LEMBAR UMPAN BALIK DOKTER / FASKES</div>
        <table class="right-meta">
          <tr><td style="width:120px;">Nama Pasien</td><td>: ${esc(item.nama)}</td></tr>
          <tr><td>Tanggal Periksa</td><td>: ___________________________</td></tr>
        </table>
        <div class="lines-section"><div class="lines-label">1. Anamnesis & Pemeriksaan Fisik:</div><div class="dot-line"></div><div class="dot-line"></div><div class="dot-line"></div></div>
        <div class="lines-section"><div class="lines-label">2. Hasil Pemeriksaan Penunjang / Lab:</div><div class="dot-line"></div><div class="dot-line"></div><div class="dot-line"></div></div>
        <div class="lines-section"><div class="lines-label">3. Diagnosis & Terapi / Tindak Lanjut:</div><div class="dot-line"></div><div class="dot-line"></div><div class="dot-line"></div></div>
        <div class="lines-section">
          <div class="lines-label">4. Rekomendasi Kelaikan Kerja:</div>
          <div class="chk-row">
            <div class="chk-box"><span class="sq"></span> FIT</div>
            <div class="chk-box"><span class="sq"></span> FIT WITH NOTE</div>
            <div class="chk-box"><span class="sq"></span> UNFIT</div>
          </div>
        </div>
      </div>
      <div style="text-align:right;font-size:9.5px;margin-top:12px;">
        <div>Dokter Pemeriksa,</div>
        <div style="margin-top:34px;">( ___________________________ )</div>
      </div>
    </div>
  </div>
</body>
</html>`;
  }

  const paketListHtml =
    item.paket_pemeriksaan && item.paket_pemeriksaan.length > 0
      ? `<ul style="margin:4px 0 0 18px;padding:0;">${item.paket_pemeriksaan.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>`
      : '-';

  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>Surat Pengantar MCU - ${esc(item.nama)}</title>
  <style>
    @page { size: A4 portrait; margin: 15mm; }
    body { font-family: Arial, Helvetica, sans-serif; color: #111; font-size: 11.5px; line-height: 1.5; margin: 0; }
    .hdr { border-bottom: 2.5px solid #111; padding-bottom: 8px; margin-bottom: 14px; display: flex; justify-content: space-between; align-items: flex-end; }
    .tbl { width: 100%; border-collapse: collapse; margin: 10px 0; }
    .tbl td { padding: 4px 6px; vertical-align: top; }
    .tbl td.l { width: 170px; font-weight: 700; }
    .box { border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px 12px; margin: 10px 0; background: #f8fafc; }
    @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
  </style>
</head>
<body>
  <div class="hdr">
    <div>
      <div style="font-size:14px;font-weight:800;">PT BAGONG DEKAKA MAKMUR</div>
      <div style="font-size:10px;color:#475569;">QSHE MEDIC - HEALTH & MEDICAL CHECK UP</div>
    </div>
    <div style="text-align:right;">
      <div style="font-size:13px;font-weight:800;">SURAT PENGANTAR MCU</div>
      <div style="font-size:10.5px;font-weight:700;color:#0284c7;">${esc(noSurat)}</div>
    </div>
  </div>
  <p>Kepada Yth,<br/><strong>${esc(item.faskes_tujuan)}</strong><br/><span style="font-size:10.5px;color:#475569;">${esc(item.alamat_faskes)}</span></p>
  <p>${esc(item.paragraf_pendukung)}</p>
  <table class="tbl">
    <tr><td class="l">Kategori Pemeriksaan</td><td>: <strong>${esc(jenisLabel)}</strong></td></tr>
    <tr><td class="l">Nama Lengkap</td><td>: <strong>${esc(item.nama)}</strong></td></tr>
    <tr><td class="l">NIK Karyawan / KTP</td><td>: ${esc(item.nik_karyawan || '-')} / ${esc(item.nik_ktp || '-')}</td></tr>
    <tr><td class="l">Jenis Kelamin / Usia</td><td>: ${esc(item.jenis_kelamin || '-')} / ${item.usia ? `${item.usia} Tahun` : '-'}</td></tr>
    <tr><td class="l">Jabatan / Departemen</td><td>: ${esc(item.jabatan || '-')} / ${esc(item.departemen || '-')}</td></tr>
    <tr><td class="l">Site / Client</td><td>: ${esc(item.site)} ${item.client ? `(${esc(item.client)})` : ''}</td></tr>
    ${item.is_mutasi ? `<tr><td class="l">Keterangan Mutasi</td><td>: Mutasi dari <strong>${esc(item.site_asal)}</strong> ke <strong>${esc(item.site_tujuan)}</strong></td></tr>` : ''}
    <tr><td class="l">Rencana Tanggal MCU</td><td>: <strong>${esc(fmtTanggal(item.tanggal_rencana))}</strong></td></tr>
    <tr><td class="l">Metode Pembayaran</td><td>: ${esc(item.metode_pembayaran)}</td></tr>
  </table>
  <div class="box">
    <div><strong>Paket / Daftar Pemeriksaan ${item.paket_nama ? `(${esc(item.paket_nama)})` : ''}:</strong></div>
    ${paketListHtml}
    ${item.parameter_tambahan ? `<div style="margin-top:8px;"><strong>Pemeriksaan Tambahan:</strong> ${esc(item.parameter_tambahan)}</div>` : ''}
    ${item.catatan_pic ? `<div style="margin-top:6px;"><strong>Catatan:</strong> ${esc(item.catatan_pic)}</div>` : ''}
  </div>
  <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:24px;">
    <div>
      <div style="font-size:9px;color:#475569;">Scan QR untuk verifikasi keaslian dokumen:</div>
      ${qrImgHtml}
    </div>
    <div style="text-align:right;">
      <div>${esc(tglSurat)}</div>
      <div style="font-weight:700;">QSHE Medic PT Bagong Dekaka Makmur</div>
      <div style="margin-top:28px;font-weight:700;">${esc(item.qshe_by_name || 'Menunggu Pengesahan')}</div>
    </div>
  </div>
</body>
</html>`;
}

export function buildBatchPrintHtml(
  batch: SuratPengantarBatchItem,
  members: SuratPengantarItem[],
  qrDataUrl: string,
  kategoriMap: Map<string, MasterKategoriMcu>,
): string {
  const rowsHtml = members
    .map((m, idx) => {
      const katLabel = kategoriMap.get(m.jenis_pengantar)?.short_label || m.jenis_pengantar;
      const pktText = m.paket_nama || (m.paket_pemeriksaan || []).slice(0, 4).join(', ') || '-';
      const tambText = m.parameter_tambahan ? `<br/><small>+ ${esc(m.parameter_tambahan)}</small>` : '';
      return `<tr>
        <td style="text-align:center;">${idx + 1}</td>
        <td>${esc(m.nik_karyawan || m.nik_ktp || '-')}</td>
        <td><strong>${esc(m.nama)}</strong></td>
        <td>${esc(m.jabatan || '-')}</td>
        <td>${esc(katLabel)}</td>
        <td>${esc(pktText)}${tambText}</td>
        <td>${esc(m.metode_pembayaran)}</td>
      </tr>`;
    })
    .join('');

  const qrImgHtml = qrDataUrl
    ? `<img src="${qrDataUrl}" alt="QR Verifikasi Batch" style="width:76px;height:76px;display:block;margin:4px 0;" />`
    : '';

  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>Batch Surat Pengantar MCU - ${esc(batch.no_surat || batch.site)}</title>
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    body { font-family: Arial, Helvetica, sans-serif; color: #111; font-size: 10.5px; line-height: 1.45; margin: 0; }
    .hdr { border-bottom: 2px solid #111; padding-bottom: 8px; margin-bottom: 12px; display: flex; justify-content: space-between; align-items: flex-end; }
    table.grid { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 10px; }
    table.grid th, table.grid td { border: 1px solid #334155; padding: 5px 6px; vertical-align: top; text-align: left; }
    table.grid th { background: #e2e8f0; font-weight: 700; }
    @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
  </style>
</head>
<body>
  <div class="hdr">
    <div>
      <div style="font-size:13px;font-weight:800;">PT BAGONG DEKAKA MAKMUR</div>
      <div style="font-size:10px;color:#475569;">SURAT PENGANTAR MCU GABUNGAN (BATCH)</div>
    </div>
    <div style="text-align:right;">
      <div style="font-size:12px;font-weight:800;color:#0284c7;">${esc(batch.no_surat || '(DRAFT)')}</div>
      <div style="font-size:10px;">Site: ${esc(batch.site)} | Tanggal MCU: ${esc(fmtTanggal(batch.tanggal_rencana))}</div>
    </div>
  </div>
  <p>Kepada Yth, <strong>${esc(batch.faskes_tujuan)}</strong> (${esc(batch.alamat_faskes || '-')}).<br/>
  ${esc(batch.paragraf_pendukung || 'Mohon kesediaan untuk melaksanakan pemeriksaan Medical Check Up bagi daftar peserta berikut:')}</p>
  <table class="grid">
    <thead>
      <tr>
        <th style="width:30px;text-align:center;">No</th>
        <th style="width:110px;">NIK</th>
        <th>Nama Lengkap</th>
        <th>Jabatan</th>
        <th style="width:100px;">Kategori MCU</th>
        <th>Paket &amp; Pemeriksaan Tambahan</th>
        <th style="width:90px;">Pembayaran</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:18px;">
    <div>
      <div style="font-size:9px;color:#475569;">Verifikasi Digital QR Batch:</div>
      ${qrImgHtml}
    </div>
    <div style="text-align:right;">
      <div>${esc(fmtTanggal(batch.qshe_at || batch.created_at))}</div>
      <div style="font-weight:700;">QSHE Medic PT Bagong Dekaka Makmur</div>
      <div style="margin-top:24px;font-weight:700;">${esc(batch.qshe_by_name || '-')}</div>
    </div>
  </div>
</body>
</html>`;
}
