import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, type PointerEvent } from "react";

export type SignatureHandle = {
  clear: () => void;
  /** PNG of the drawn signature (transparent background). */
  toBlob: () => Promise<Blob | null>;
};

type Props = {
  label: string;
  /** Called when the canvas goes from empty to inked and back. */
  onInkChange: (hasInk: boolean) => void;
  disabled?: boolean;
};

const LINE_WIDTH = 2.5;

/** Freehand signature on a canvas through pointer events (finger, pen or mouse). Stroke color follows the CSS `color`. */
export const SignatureCanvas = forwardRef<SignatureHandle, Props>(function SignatureCanvas(
  { label, onInkChange, disabled = false },
  ref,
) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const inked = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);

  const fit = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || inked.current) return;
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(canvas.clientWidth * ratio);
    const height = Math.round(canvas.clientHeight * ratio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
  }, []);

  useEffect(() => {
    fit();
    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(fit);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [fit]);

  const setInk = useCallback(
    (value: boolean) => {
      if (inked.current === value) return;
      inked.current = value;
      onInkChange(value);
    },
    [onInkChange],
  );

  useImperativeHandle(
    ref,
    () => ({
      clear() {
        const canvas = canvasRef.current;
        canvas?.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
        last.current = null;
        setInk(false);
        fit();
      },
      toBlob() {
        const canvas = canvasRef.current;
        return new Promise((resolve) => (canvas ? canvas.toBlob(resolve, "image/png") : resolve(null)));
      },
    }),
    [fit, setInk],
  );

  function point(event: PointerEvent<HTMLCanvasElement>) {
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  function stroke(event: PointerEvent<HTMLCanvasElement>, from: { x: number; y: number }, to: { x: number; y: number }) {
    const canvas = event.currentTarget;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.strokeStyle = getComputedStyle(canvas).color;
    context.lineWidth = LINE_WIDTH * (window.devicePixelRatio || 1);
    context.lineCap = "round";
    context.lineJoin = "round";
    context.beginPath();
    context.moveTo(from.x, from.y);
    context.lineTo(to.x, to.y);
    context.stroke();
  }

  function onPointerDown(event: PointerEvent<HTMLCanvasElement>) {
    if (disabled) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drawing.current = true;
    const start = point(event);
    last.current = start;
    stroke(event, start, { x: start.x + 0.01, y: start.y });
    setInk(true);
  }

  function onPointerMove(event: PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current || !last.current) return;
    const next = point(event);
    stroke(event, last.current, next);
    last.current = next;
  }

  function endStroke(event: PointerEvent<HTMLCanvasElement>) {
    drawing.current = false;
    last.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }

  return (
    <canvas
      ref={canvasRef}
      className="signature-canvas"
      role="img"
      aria-label={label}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endStroke}
      onPointerCancel={endStroke}
    />
  );
});
