import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut } from 'lucide-react';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import styles from './DocumentReaderPage.module.css';

interface PdfViewerProps {
  file: File;
}

export function PdfViewer({ file }: PdfViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);

  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [numPages, setNumPages] = useState(0);
  const [scale, setScale] = useState(1.2);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    let loadedDoc: PDFDocumentProxy | null = null;

    const loadPdf = async () => {
      setLoading(true);
      setError(null);
      try {
        const pdfjs = await import('pdfjs-dist');
        pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

        const buffer = await file.arrayBuffer();
        const loadingTask = pdfjs.getDocument({ data: buffer });
        const doc = await loadingTask.promise;
        if (cancelled) {
          await (doc as unknown as { destroy?: () => Promise<void> }).destroy?.();
          return;
        }
        loadedDoc = doc;
        setPdfDoc(doc);
        setNumPages(doc.numPages);
        setPageNumber(1);
      } catch {
        if (!cancelled) {
          setError('Could not open this PDF. It may be corrupted or password-protected.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadPdf();

    return () => {
      cancelled = true;
      renderTaskRef.current?.cancel();
      if (loadedDoc) {
        void (loadedDoc as unknown as { destroy?: () => Promise<void> }).destroy?.();
      }
    };
  }, [file]);

  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    let cancelled = false;

    const renderPage = async () => {
      try {
        renderTaskRef.current?.cancel();
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled || !canvasRef.current) return;

        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);

        const task = page.render({ canvas, canvasContext: ctx, viewport });
        renderTaskRef.current = task;
        await task.promise;
      } catch {
        // Ignore expected cancellations when flipping pages quickly
      }
    };

    void renderPage();
    return () => {
      cancelled = true;
      renderTaskRef.current?.cancel();
    };
  }, [pdfDoc, pageNumber, scale]);

  if (loading) return <p className={styles.hint}>Loading PDF locally...</p>;
  if (error) return <p className={`${styles.alert} ${styles.alertError}`}>{error}</p>;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
      <div className={styles.toolbar}>
        <button
          type="button"
          className={styles.secondaryBtn}
          disabled={pageNumber <= 1}
          onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
        >
          <ChevronLeft size={16} aria-hidden="true" />
          Prev
        </button>
        <span className={styles.hint}>
          Page {pageNumber} of {numPages}
        </span>
        <button
          type="button"
          className={styles.secondaryBtn}
          disabled={pageNumber >= numPages}
          onClick={() => setPageNumber((p) => Math.min(numPages, p + 1))}
        >
          Next
          <ChevronRight size={16} aria-hidden="true" />
        </button>

        <button
          type="button"
          className={styles.secondaryBtn}
          aria-label="Zoom out"
          onClick={() => setScale((s) => Math.max(0.6, Number((s - 0.2).toFixed(1))))}
        >
          <ZoomOut size={16} aria-hidden="true" />
        </button>
        <span className={styles.hint}>{Math.round(scale * 100)}%</span>
        <button
          type="button"
          className={styles.secondaryBtn}
          aria-label="Zoom in"
          onClick={() => setScale((s) => Math.min(2.6, Number((s + 0.2).toFixed(1))))}
        >
          <ZoomIn size={16} aria-hidden="true" />
        </button>
      </div>

      <div className={styles.pdfStage}>
        <canvas ref={canvasRef} className={styles.pdfCanvas} />
      </div>
    </div>
  );
}
