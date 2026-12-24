import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Download, Eraser, Trash2 } from 'lucide-react';
import styles from './RebootPage.module.css';

const COZY_COLORS = [
  '#2f2620', // Espresso
  '#5b7c65', // Sage
  '#b86f52', // Terracotta
  '#7b6b99', // Lavender
  '#b5843b', // Honey
  '#557b8e', // Misty Sky
  '#a86472', // Dusty Rose
];

const PAPER_BG = '#fffdf9';

export function SketchPad() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

  const [color, setColor] = useState(COZY_COLORS[0]);
  const [brushSize, setBrushSize] = useState(5);
  const [eraser, setEraser] = useState(false);

  const paintBackground = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = PAPER_BG;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(320, Math.round(rect.width * 2));
    canvas.height = Math.max(240, Math.round(rect.height * 2));
    paintBackground();
  }, []);

  const getPoint = (event: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    drawingRef.current = true;
    lastPointRef.current = getPoint(event);
  };

  const handlePointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !lastPointRef.current) return;

    const next = getPoint(event);
    ctx.strokeStyle = eraser ? PAPER_BG : color;
    ctx.lineWidth = (eraser ? brushSize * 3 : brushSize) * 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y);
    ctx.lineTo(next.x, next.y);
    ctx.stroke();
    lastPointRef.current = next;
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
    lastPointRef.current = null;
  };

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = url;
    link.download = `lifehub-sketch-${new Date().toISOString().slice(0, 10)}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <section className={styles.card} aria-label="Cozy sketch pad">
      <div className={styles.sketchToolbar}>
        <div className={styles.swatchRow} role="group" aria-label="Brush colors">
          {COZY_COLORS.map((swatch) => (
            <button
              key={swatch}
              type="button"
              aria-label={`Color ${swatch}`}
              className={`${styles.swatch} ${!eraser && color === swatch ? styles.swatchActive : ''}`}
              style={{ backgroundColor: swatch }}
              onClick={() => {
                setColor(swatch);
                setEraser(false);
              }}
            />
          ))}
        </div>

        <label className={styles.hint} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
          Size
          <input
            type="range"
            min={2}
            max={18}
            value={brushSize}
            onChange={(event) => setBrushSize(Number(event.target.value))}
          />
        </label>

        <div className={styles.buttonRow}>
          <button
            type="button"
            className={eraser ? styles.primaryBtn : styles.secondaryBtn}
            onClick={() => setEraser((prev) => !prev)}
          >
            <Eraser size={15} aria-hidden="true" />
            Eraser
          </button>
          <button type="button" className={styles.secondaryBtn} onClick={paintBackground}>
            <Trash2 size={15} aria-hidden="true" />
            Clear
          </button>
          <button type="button" className={styles.primaryBtn} onClick={handleDownload}>
            <Download size={15} aria-hidden="true" />
            Save PNG
          </button>
        </div>
      </div>

      <div className={styles.canvasWrap}>
        <canvas
          ref={canvasRef}
          className={styles.sketchCanvas}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        />
      </div>
      <p className={styles.hint}>
        Draw with your mouse, stylus, or finger. Everything stays strictly on your device until you
        choose Save PNG.
      </p>
    </section>
  );
}
