import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { FileText, Upload, X } from 'lucide-react';
import { formatBytes } from '../../core/validation/fileValidation';
import { sanitizeHtml } from '../../core/security/sanitize';
import { StatusBadge } from '../../shared/components/StatusBadge';
import { PdfViewer } from './PdfViewer';
import {
  capTableRows,
  READER_ACCEPT,
  READER_MAX_COLS,
  READER_MAX_ROWS,
  validateReaderFile,
  type DocumentKind,
} from './readerUtils';
import styles from './DocumentReaderPage.module.css';

interface LoadedDocument {
  file: File;
  kind: DocumentKind;
  sanitizedName: string;
  objectUrl?: string;
  textContent?: string;
  sanitizedHtml?: string;
  tableData?: {
    headers: string[];
    body: string[][];
    truncatedRows: boolean;
    truncatedCols: boolean;
  };
}

export function DocumentReaderPage() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [doc, setDoc] = useState<LoadedDocument | null>(null);

  useEffect(() => {
    return () => {
      if (doc?.objectUrl) {
        URL.revokeObjectURL(doc.objectUrl);
      }
    };
  }, [doc]);

  const clearDocument = () => {
    setDoc(null);
    setError(null);
  };

  const openFile = async (file: File) => {
    setError(null);
    const check = validateReaderFile(file);
    if (!check.ok) {
      setError(check.error ?? 'Could not open this file.');
      return;
    }

    setLoading(true);
    try {
      if (check.kind === 'pdf') {
        setDoc({ file, kind: 'pdf', sanitizedName: check.sanitizedName });
        return;
      }

      if (check.kind === 'image' || check.kind === 'audio' || check.kind === 'video') {
        const objectUrl = URL.createObjectURL(file);
        setDoc({ file, kind: check.kind, sanitizedName: check.sanitizedName, objectUrl });
        return;
      }

      if (check.kind === 'text') {
        const textContent = await file.text();
        setDoc({ file, kind: 'text', sanitizedName: check.sanitizedName, textContent });
        return;
      }

      if (check.kind === 'docx') {
        const mammoth = await import('mammoth');
        const buffer = await file.arrayBuffer();
        const result = await mammoth.convertToHtml({ arrayBuffer: buffer });
        const clean = sanitizeHtml(result.value);
        setDoc({ file, kind: 'docx', sanitizedName: check.sanitizedName, sanitizedHtml: clean });
        return;
      }

      if (check.kind === 'csv') {
        const Papa = (await import('papaparse')).default;
        const text = await file.text();
        const parsed = Papa.parse<string[]>(text, { skipEmptyLines: true });
        const tableData = capTableRows(parsed.data);
        setDoc({ file, kind: 'csv', sanitizedName: check.sanitizedName, tableData });
        return;
      }

      if (check.kind === 'xlsx') {
        const readXlsxFile = (await import('read-excel-file/browser')).default;
        const rows = await readXlsxFile(file);
        const tableData = capTableRows(rows);
        setDoc({ file, kind: 'xlsx', sanitizedName: check.sanitizedName, tableData });
      }
    } catch {
      setError('Could not read this file. It may be damaged or in an unsupported variant.');
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) void openFile(file);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void openFile(file);
  };

  return (
    <div className={styles.page}>
      <section className={styles.intro}>
        <div>
          <h2 className={styles.heading}>Universal Document Reader</h2>
          <p className={styles.subtitle}>
            Open PDFs, Word (.docx), Excel (.xlsx), CSV, text, images, audio, and video locally.
            Files are never executed and never uploaded.
          </p>
        </div>
        <StatusBadge tone="brand">100% Offline</StatusBadge>
      </section>

      <div
        className={`${styles.dropzone} ${dragging ? styles.dropzoneActive : ''}`}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
      >
        <span className={styles.dropIcon} aria-hidden="true">
          <FileText size={26} />
        </span>
        <div>
          <strong>Drop a file here or choose from your device</strong>
          <p className={styles.hint} style={{ marginTop: '0.25rem' }}>
            Supported: PDF, DOCX, XLSX, CSV, TXT, MD, PNG/JPG/WebP/GIF, MP3/M4A/WAV/OGG, MP4/WebM
          </p>
        </div>
        <button
          type="button"
          className={styles.primaryBtn}
          disabled={loading}
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload size={16} aria-hidden="true" />
          {loading ? 'Opening...' : 'Choose File'}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept={READER_ACCEPT}
          className={styles.hiddenInput}
          aria-label="Choose a document or media file"
          onChange={handleFileChange}
        />
      </div>

      {error && (
        <p className={`${styles.alert} ${styles.alertError}`} role="alert">
          {error}
        </p>
      )}

      {doc && (
        <section className={styles.viewerCard} aria-label="Document preview">
          <div className={styles.viewerHeader}>
            <div className={styles.fileMeta}>
              <h3 className={styles.fileName}>{doc.sanitizedName}</h3>
              <span className={styles.fileSub}>
                {doc.kind.toUpperCase()} · {formatBytes(doc.file.size)}
              </span>
            </div>
            <button type="button" className={styles.secondaryBtn} onClick={clearDocument}>
              <X size={15} aria-hidden="true" />
              Close
            </button>
          </div>

          {doc.kind === 'pdf' && <PdfViewer file={doc.file} />}

          {doc.kind === 'docx' && doc.sanitizedHtml !== undefined && (
            <div
              className={styles.docxBody}
              // Sanitized via DOMPurify in sanitizeHtml() before rendering
              dangerouslySetInnerHTML={{ __html: doc.sanitizedHtml }}
            />
          )}

          {doc.kind === 'text' && doc.textContent !== undefined && (
            <pre className={styles.plainText}>{doc.textContent}</pre>
          )}

          {(doc.kind === 'csv' || doc.kind === 'xlsx') && doc.tableData && (
            <>
              {(doc.tableData.truncatedRows || doc.tableData.truncatedCols) && (
                <p className={`${styles.alert} ${styles.alertWarning}`}>
                  Showing the first {READER_MAX_ROWS} rows and {READER_MAX_COLS} columns to keep
                  your device fast.
                </p>
              )}
              <div className={styles.tableWrap}>
                <table className={styles.dataTable}>
                  {doc.tableData.headers.length > 0 && (
                    <thead>
                      <tr>
                        {doc.tableData.headers.map((header, idx) => (
                          <th key={idx}>{header || `Col ${idx + 1}`}</th>
                        ))}
                      </tr>
                    </thead>
                  )}
                  <tbody>
                    {doc.tableData.body.map((row, rowIdx) => (
                      <tr key={rowIdx}>
                        {row.map((cell, colIdx) => (
                          <td key={colIdx}>{cell}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {doc.kind === 'image' && doc.objectUrl && (
            <img src={doc.objectUrl} alt={doc.sanitizedName} className={styles.mediaImage} />
          )}

          {doc.kind === 'audio' && doc.objectUrl && (
            <audio src={doc.objectUrl} controls className={styles.mediaAudio} />
          )}

          {doc.kind === 'video' && doc.objectUrl && (
            <video src={doc.objectUrl} controls playsInline className={styles.mediaVideo} />
          )}
        </section>
      )}
    </div>
  );
}

export default DocumentReaderPage;
