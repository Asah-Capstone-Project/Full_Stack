import { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  UploadCloud,
  X,
} from 'lucide-react';
import { ERROR_CODES, ERROR_MESSAGES } from '../../constants/errorCodes';
import {
  downloadSalesTemplate,
  importSalesFile,
} from '../../services/salesService';
import {
  formatCompactDateRange,
  formatInteger,
} from '../../utils/formatters';

const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MiB (4.194.304 byte) sesuai Kontrak API v1.4
const ALLOWED_EXTENSIONS = ['.csv', '.xlsx'];

const TEMPLATE_COLUMNS = [
  'tanggal_transaksi',
  'nama_produk',
  'kategori_order',
  'jumlah_terjual',
  'total_harga',
];

function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 1024) {
    return `${bytes || 0} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function validateFileBeforeUpload(file) {
  if (!file) {
    return 'Pilih file CSV atau XLSX terlebih dahulu.';
  }

  const lowerName = file.name.toLowerCase();
  const hasValidExt = ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
  if (!hasValidExt) {
    return 'Format file tidak didukung. Gunakan file .csv atau .xlsx sesuai template.';
  }

  if (file.size === 0) {
    return 'File kosong atau tidak berisi data penjualan.';
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    return ERROR_MESSAGES[ERROR_CODES.FILE_TOO_LARGE];
  }

  return null;
}

export default function SalesBulkImportCard({ onImported }) {
  const fileInputRef = useRef(null);

  const [selectedFile, setSelectedFile] = useState(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [downloadingFormat, setDownloadingFormat] = useState(null);
  const [templateError, setTemplateError] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [importError, setImportError] = useState(null);

  const handleSelectFile = (file) => {
    setImportResult(null);
    setImportError(null);

    if (!file) {
      setSelectedFile(null);
      return;
    }

    const validationMessage = validateFileBeforeUpload(file);
    if (validationMessage) {
      setSelectedFile(null);
      setImportError({
        code: file.size > MAX_UPLOAD_BYTES
          ? ERROR_CODES.FILE_TOO_LARGE
          : ERROR_CODES.UNSUPPORTED_FILE_TYPE,
        message: validationMessage,
        details: [],
        importId: null,
      });
      return;
    }

    setSelectedFile(file);
  };

  const handleInputChange = (event) => {
    const file = event.target.files?.[0] || null;
    handleSelectFile(file);
    event.target.value = '';
  };

  const handleDragOver = (event) => {
    event.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = (event) => {
    event.preventDefault();
    setIsDragOver(false);
  };

  const handleDrop = (event) => {
    event.preventDefault();
    setIsDragOver(false);
    const droppedFile = event.dataTransfer.files?.[0] || null;
    handleSelectFile(droppedFile);
  };

  const handleDownloadTemplate = async (format) => {
    if (downloadingFormat) {
      return;
    }
    setTemplateError('');
    setDownloadingFormat(format);
    try {
      await downloadSalesTemplate(format);
    } catch (err) {
      setTemplateError(
        err?.message || 'Gagal mengunduh template penjualan. Coba lagi.',
      );
    } finally {
      setDownloadingFormat(null);
    }
  };

  const handleUpload = async () => {
    if (!selectedFile || isUploading) {
      return;
    }

    const validationMessage = validateFileBeforeUpload(selectedFile);
    if (validationMessage) {
      setImportError({
        code: ERROR_CODES.VALIDATION_FAILED,
        message: validationMessage,
        details: [],
        importId: null,
      });
      return;
    }

    setIsUploading(true);
    setImportError(null);
    setImportResult(null);

    try {
      const result = await importSalesFile(selectedFile);
      setImportResult(result);
      setSelectedFile(null);
      onImported?.();
    } catch (err) {
      const code = err?.code || ERROR_CODES.INTERNAL_ERROR;
      setImportError({
        code,
        message:
          err?.message ||
          ERROR_MESSAGES[code] ||
          ERROR_MESSAGES[ERROR_CODES.INTERNAL_ERROR],
        details: Array.isArray(err?.details) ? err.details : [],
        importId: err?.importId || null,
      });
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <section
      aria-label="Unggah rekap massal CSV atau XLSX"
      className="min-w-0 overflow-hidden rounded-[24px] border border-neutral-border bg-neutral-surface p-5 md:p-6 shadow-2xs flex flex-col gap-4"
    >
      {/* Header Kartu */}
      <h2 className="text-heading-3 md:text-heading-2 text-brand-secondary">
        Unggah Rekap Massal (CSV / XLSX)
      </h2>

      {/* Daftar 5 Kolom Standar */}
      <div className="space-y-2">
        <p className="text-label-caption text-text-muted">
          Kolom template resmi:
        </p>
        <div className="flex flex-wrap gap-1.5">
          {TEMPLATE_COLUMNS.map((col) => (
            <code
              key={col}
              className="rounded-lg border border-neutral-border bg-neutral-bg px-2.5 py-1 font-mono text-[11px] leading-4 font-semibold text-brand-secondary"
            >
              {col}
            </code>
          ))}
        </div>
      </div>

      {/* Tombol Unduh Template (XLSX Utama, CSV Sekunder) */}
      <div className="space-y-2">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <button
            type="button"
            onClick={() => handleDownloadTemplate('xlsx')}
            disabled={Boolean(downloadingFormat)}
            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-primary px-4 py-2.5 text-[12.5px] font-bold text-brand-secondary shadow-2xs hover:opacity-95 transition-opacity cursor-pointer disabled:opacity-60"
          >
            {downloadingFormat === 'xlsx' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
            ) : (
              <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>Unduh Template Excel (.xlsx)</span>
          </button>

          <button
            type="button"
            onClick={() => handleDownloadTemplate('csv')}
            disabled={Boolean(downloadingFormat)}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-neutral-border bg-neutral-surface px-3.5 py-2.5 text-[12px] font-medium text-text-muted hover:text-brand-secondary hover:bg-neutral-bg transition-colors cursor-pointer disabled:opacity-60 shrink-0"
          >
            {downloadingFormat === 'csv' && (
              <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
            )}
            <span>Format CSV</span>
          </button>
        </div>

        <p className="text-[11.5px] leading-4 text-text-muted">
          Disarankan pakai Excel (.xlsx) karena kolom terpisah, ada dropdown{' '}
          <code className="font-mono text-[11px] text-brand-secondary">
            kategori_order
          </code>
          , dan sheet Petunjuk.
        </p>

        {templateError && (
          <p className="text-label-caption text-brand-accent [overflow-wrap:anywhere]">
            {templateError}
          </p>
        )}
      </div>

      {/* Area Drag-and-Drop / Pilih File */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => fileInputRef.current?.click()}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`rounded-2xl border-2 border-dashed p-5 text-center transition-colors cursor-pointer ${
          isDragOver
            ? 'border-brand-secondary bg-brand-yellow-soft/80'
            : 'border-brand-primary bg-brand-yellow-soft/35 hover:bg-brand-yellow-soft/60'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          onChange={handleInputChange}
          className="hidden"
          aria-label="Pilih file CSV atau XLSX"
        />

        <div className="mx-auto mb-2.5 flex h-10 w-10 items-center justify-center rounded-full bg-brand-yellow-soft text-brand-secondary border border-brand-primary/40">
          <UploadCloud className="h-5 w-5" aria-hidden="true" />
        </div>

        <p className="text-[13px] leading-5 font-semibold text-brand-secondary">
          Seret file CSV atau Excel ke sini, atau{' '}
          <span className="underline decoration-brand-primary underline-offset-2">
            klik untuk memilih file
          </span>
        </p>
        <p className="mt-1 text-[11px] leading-4 text-text-muted">
          Maks. 4 MiB (Format: .csv, .xlsx)
        </p>
      </div>

      {/* Catatan Kompatibilitas Format Lama */}
      <p className="text-[11.5px] leading-4 text-text-muted">
        File format lama (dengan kolom{' '}
        <code className="font-mono text-[11px] text-brand-secondary">
          jumlah_produksi
        </code>
        ) tetap diterima saat unggah.
      </p>

      {/* File Terpilih & Tombol Unggah */}
      {selectedFile && (
        <div className="min-w-0 overflow-hidden rounded-xl border border-neutral-border bg-neutral-bg p-3 space-y-3">
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <FileSpreadsheet
                className="h-4 w-4 shrink-0 text-brand-secondary"
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                <p
                  title={selectedFile.name}
                  className="text-label-caption font-semibold text-brand-secondary truncate"
                >
                  {selectedFile.name}
                </p>
                <p className="text-[11px] text-text-muted">
                  {formatFileSize(selectedFile.size)}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelectedFile(null)}
              disabled={isUploading}
              aria-label="Hapus file terpilih"
              className="shrink-0 rounded-lg p-1 text-text-muted hover:text-brand-accent cursor-pointer disabled:opacity-50"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleUpload}
            disabled={isUploading}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand-secondary px-4 text-body-medium font-semibold text-neutral-surface hover:opacity-95 transition-opacity cursor-pointer disabled:opacity-60"
          >
            {isUploading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                <span>Mengunggah &amp; Memvalidasi...</span>
              </>
            ) : (
              <span>Unggah &amp; Simpan Rekap</span>
            )}
          </button>
        </div>
      )}

      {/* Ringkasan Impor Berhasil (201) */}
      {importResult && (
        <div
          role="status"
          className="min-w-0 overflow-hidden rounded-2xl border border-brand-primary bg-brand-yellow-soft px-4 py-3.5 text-brand-secondary space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2 font-bold text-[13px] min-w-0">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Impor Rekap Berhasil</span>
            </div>
            {importResult.format && (
              <span className="shrink-0 rounded-full bg-brand-secondary px-2.5 py-0.5 text-[10.5px] font-semibold text-brand-yellow-soft">
                {importResult.format === 'ds'
                  ? 'Format Dataset DS'
                  : 'Format Template'}
              </span>
            )}
          </div>

          <p className="text-[12.5px] leading-5 [overflow-wrap:anywhere]">
            Tersimpan{' '}
            <strong>{formatInteger(importResult.inserted_rows)}</strong> dari{' '}
            <strong>{formatInteger(importResult.total_rows)}</strong> baris dari{' '}
            <span className="font-medium [overflow-wrap:anywhere]">
              {importResult.file_name}
            </span>
            .
          </p>

          {importResult.date_from && importResult.date_to && (
            <p className="text-[11.5px] text-brand-secondary/80">
              Rentang tanggal:{' '}
              <strong>
                {formatCompactDateRange(
                  importResult.date_from,
                  importResult.date_to,
                )}
              </strong>
            </p>
          )}

          {typeof importResult.inferred_zero_rows === 'number' &&
            importResult.inferred_zero_rows > 0 && (
              <p className="text-[11.5px] text-brand-secondary/85">
                Termasuk{' '}
                <strong>{formatInteger(importResult.inferred_zero_rows)}</strong>{' '}
                baris nol asumsi DS.
              </p>
            )}

          {importResult.note && (
            <p className="text-[11.5px] leading-4 text-brand-secondary/80 border-t border-brand-primary/40 pt-1.5 [overflow-wrap:anywhere]">
              {importResult.note}
            </p>
          )}

          {Array.isArray(importResult.excluded_products) &&
            importResult.excluded_products.length > 0 && (
              <div className="rounded-xl border border-brand-primary/45 bg-neutral-surface/85 p-2.5 space-y-1.5">
                <p className="text-[11px] font-bold text-brand-secondary">
                  Produk dikecualikan (
                  {formatInteger(importResult.excluded_products.length)}):
                </p>
                <div className="max-h-28 overflow-y-auto space-y-1 text-[11px] text-text-muted">
                  {importResult.excluded_products.map((item, idx) => (
                    <div
                      key={`${item.product_name}-${idx}`}
                      className="flex items-center justify-between gap-2 min-w-0"
                    >
                      <span className="truncate font-medium text-brand-secondary">
                        {item.product_name}
                      </span>
                      <span className="shrink-0">
                        {formatInteger(item.rows)} brs •{' '}
                        {formatInteger(item.quantity_sold)} pcs
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
        </div>
      )}

      {/* Peringatan Validasi / Error Impor */}
      {importError && (
        <div
          role="alert"
          className="min-w-0 overflow-hidden rounded-2xl border border-brand-accent/25 bg-brand-accent/8 p-4 space-y-3 text-brand-accent"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <div className="space-y-1 min-w-0 flex-1">
              <p className="text-[13px] leading-5 font-bold">
                Peringatan Validasi File Rekap
              </p>
              <p className="text-[12px] leading-5 text-brand-accent/90 [overflow-wrap:anywhere]">
                {importError.message}
              </p>
              {importError.importId && (
                <p className="text-[10.5px] font-mono opacity-80 break-all">
                  ID Impor: {importError.importId}
                </p>
              )}
            </div>
          </div>

          {importError.code === ERROR_CODES.IMPORT_VALIDATION_FAILED &&
            importError.details.length > 0 && (
              <div className="max-h-52 overflow-auto rounded-xl border border-brand-accent/20 bg-neutral-surface">
                <table className="w-full text-left border-collapse text-[11.5px]">
                  <thead>
                    <tr className="border-b border-neutral-border bg-neutral-bg text-text-muted">
                      <th className="px-2.5 py-2 font-semibold whitespace-nowrap">
                        Baris
                      </th>
                      <th className="px-2.5 py-2 font-semibold whitespace-nowrap">
                        Kolom
                      </th>
                      <th className="px-2.5 py-2 font-semibold">Pesan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-border/70 text-text-primary">
                    {importError.details.map((detail, idx) => (
                      <tr key={`${detail.row}-${detail.column}-${idx}`}>
                        <td className="px-2.5 py-2 font-semibold text-brand-accent whitespace-nowrap">
                          {detail.row ?? '—'}
                        </td>
                        <td className="px-2.5 py-2 font-mono text-[11px] text-brand-secondary [overflow-wrap:anywhere]">
                          {detail.column || '—'}
                        </td>
                        <td className="px-2.5 py-2 leading-4 [overflow-wrap:anywhere]">
                          {detail.message || detail.code}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
        </div>
      )}
    </section>
  );
}
