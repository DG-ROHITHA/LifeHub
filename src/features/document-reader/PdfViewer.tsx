import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Eye,
  Moon,
  Square,
  Volume2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import styles from './DocumentReaderPage.module.css';

interface PdfViewerProps {
  file: File;
}

type PdfTone = 'normal' | 'warm' | 'night';

export function PdfViewer({ file }: PdfViewerProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);

  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [numPages, setNumPages] = useState(0);
  const [zoomMultiplier, setZoomMultiplier] = useState(1.0);
  const [tone, setTone] = useState<PdfTone>('warm');
  const [reflowMode, setReflowMode] = useState(false);
  const [pageText, setPageText] = useState('');
  const [fontSize, setFontSize] = useState(17);
  const [speaking, setSpeaking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const stopSpeech = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  };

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
        setPageInput('1');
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
      stopSpeech();
      renderTaskRef.current?.cancel();
      if (loadedDoc) {
        void (loadedDoc as unknown as { destroy?: () => Promise<void> }).destroy?.();
      }
    };
  }, [file]);

  useEffect(() => {
    if (!pdfDoc) return;
    let cancelled = false;

    const renderOrExtract = async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        // Always extract text for Reflow mode & TTS narration
        const textContent = await page.getTextContent();
        if (!cancelled) {
          const lines = (textContent.items as Array<{ str?: string; hasEOL?: boolean }>)
            .map((item) => (item.str ?? '') + (item.hasEOL ? '\n' : ' '))
            .join('');
          setPageText(lines.replace(/[ \t]{2,}/g, ' ').trim());
        }

        if (reflowMode || !canvasRef.current) return;

        renderTaskRef.current?.cancel();
        const baseViewport = page.getViewport({ scale: 1 });
        const stageWidth = stageRef.current?.clientWidth
          ? Math.max(280, stageRef.current.clientWidth - 24)
          : 600;
        const fitScale = stageWidth / baseViewport.width;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = page.getViewport({ scale: fitScale * zoomMultiplier * dpr });

        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        canvas.style.width = `${Math.round(viewport.width / dpr)}px`;
        canvas.style.height = `${Math.round(viewport.height / dpr)}px`;

        const task = page.render({ canvas, canvasContext: ctx, viewport });
        renderTaskRef.current = task;
        await task.promise;
      } catch {
        // Ignore expected cancellations when flipping pages quickly
      }
    };

    void renderOrExtract();
    return () => {
      cancelled = true;
      renderTaskRef.current?.cancel();
    };
  }, [pdfDoc, pageNumber, zoomMultiplier, reflowMode]);

  const goToPage = (next: number) => {
    stopSpeech();
    const clamped = Math.max(1, Math.min(numPages, next));
    setPageNumber(clamped);
    setPageInput(String(clamped));
  };

  const toggleSpeak = () => {
    if (!pageText || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (speaking) {
      stopSpeech();
      return;
    }
    stopSpeech();
    const utterance = new SpeechSynthesisUtterance(pageText);
    utterance.rate = 0.98;
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  if (loading) return <p className={styles.hint}>Opening PDF locally...</p>;
  if (error) return <p className={`${styles.alert} ${styles.alertError}`}>{error}</p>;

  const canvasFilter =
    tone === 'night'
      ? 'invert(0.9) hue-rotate(180deg) contrast(0.95)'
      : tone === 'warm'
        ? 'sepia(0.18) contrast(0.98)'
        : 'none';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
      <div className={styles.toolbar}>
        <button
          type="button"
          className={styles.secondaryBtn}
          disabled={pageNumber <= 1}
          onClick={() => goToPage(pageNumber - 1)}
        >
          <ChevronLeft size={16} aria-hidden="true" />
          Prev
        </button>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const parsed = Number(pageInput);
            if (Number.isFinite(parsed)) goToPage(parsed);
          }}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
        >
          <input
            type="number"
            min={1}
            max={numPages}
            value={pageInput}
            onChange={(e) => setPageInput(e.target.value)}
            aria-label="Page number"
            style={{
              width: '56px',
              padding: '0.35rem 0.45rem',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--color-border-strong)',
              backgroundColor: 'var(--color-bg)',
              textAlign: 'center',
              fontSize: '0.86rem',
            }}
          />
          <span className={styles.hint}>/ {numPages}</span>
        </form>

        <button
          type="button"
          className={styles.secondaryBtn}
          disabled={pageNumber >= numPages}
          onClick={() => goToPage(pageNumber + 1)}
        >
          Next
          <ChevronRight size={16} aria-hidden="true" />
        </button>

        <button
          type="button"
          className={reflowMode ? styles.primaryBtn : styles.secondaryBtn}
          onClick={() => setReflowMode((r) => !r)}
        >
          {reflowMode ? <Eye size={15} aria-hidden="true" /> : <BookOpen size={15} aria-hidden="true" />}
          {reflowMode ? 'Original Page' : 'Easy Reader'}
        </button>

        <button
          type="button"
          className={styles.secondaryBtn}
          onClick={toggleSpeak}
          disabled={!pageText}
        >
          {speaking ? <Square size={14} aria-hidden="true" /> : <Volume2 size={14} aria-hidden="true" />}
          {speaking ? 'Stop' : 'Listen'}
        </button>

        {!reflowMode ? (
          <>
            <button
              type="button"
              className={styles.secondaryBtn}
              aria-label="Zoom out"
              onClick={() => setZoomMultiplier((s) => Math.max(0.7, Number((s - 0.15).toFixed(2))))}
            >
              <ZoomOut size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              className={styles.secondaryBtn}
              aria-label="Zoom in"
              onClick={() => setZoomMultiplier((s) => Math.min(2.2, Number((s + 0.15).toFixed(2))))}
            >
              <ZoomIn size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() =>
                setTone((t) => (t === 'warm' ? 'night' : t === 'night' ? 'normal' : 'warm'))
              }
            >
              <Moon size={14} aria-hidden="true" />
              {tone === 'warm' ? 'Warm' : tone === 'night' ? 'Night' : 'White'}
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => setFontSize((s) => Math.max(14, s - 2))}
            >
              A-
            </button>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => setFontSize((s) => Math.min(24, s + 2))}
            >
              A+
            </button>
          </>
        )}
      </div>

      {reflowMode ? (
        <div
          style={{
            padding: 'var(--space-5)',
            borderRadius: 'var(--radius-md)',
            backgroundColor: 'var(--color-bg)',
            fontFamily: 'Georgia, "Times New Roman", serif',
            fontSize: `${fontSize}px`,
            lineHeight: 1.8,
            whiteSpace: 'pre-wrap',
            maxHeight: '72vh',
            overflowY: 'auto',
          }}
        >
          {pageText || 'This page appears to be a scanned image with no embedded text. Switch to "Original Page" to view it.'}
        </div>
      ) : (
        <div ref={stageRef} className={styles.pdfStage}>
          <canvas
            ref={canvasRef}
            className={styles.pdfCanvas}
            style={{ filter: canvasFilter }}
          />
        </div>
      )}
    </div>
  );
}
