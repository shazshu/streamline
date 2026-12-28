import { useEffect, useRef } from 'react';

export function DotField() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d', { alpha: true });
    if (!canvas || !context) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const spacing = 26;
    const influenceRadius = 150;
    const pointer = { x: -1000, y: -1000, targetX: -1000, targetY: -1000 };
    let width = 0;
    let height = 0;
    let frame = 0;
    let dpr = 1;
    let light = document.documentElement.dataset.theme === 'light';

    const draw = () => {
      context.clearRect(0, 0, width, height);
      const columns = Math.ceil(width / spacing) + 1;
      const rows = Math.ceil(height / spacing) + 1;

      for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
          const baseX = column * spacing + 12;
          const baseY = row * spacing + 12;
          const dx = baseX - pointer.x;
          const dy = baseY - pointer.y;
          const distance = Math.sqrt(dx * dx + dy * dy);
          const influence = reducedMotion ? 0 : Math.max(0, 1 - distance / influenceRadius);
          const force = influence * influence * 5;
          const angle = Math.atan2(dy, dx);
          const x = baseX + Math.cos(angle) * force;
          const y = baseY + Math.sin(angle) * force;
          const opacity = light ? 0.62 + influence * 0.38 : 0.30 + influence * 0.38;

          context.beginPath();
          context.arc(x, y, 1.05, 0, Math.PI * 2);
          context.fillStyle = light ? `rgba(98, 62, 158, ${opacity})` : `rgba(190, 169, 222, ${opacity})`;
          context.fill();
        }
      }
    };

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw();
    };

    const animate = () => {
      const dx = pointer.targetX - pointer.x;
      const dy = pointer.targetY - pointer.y;
      pointer.x += dx * 0.18;
      pointer.y += dy * 0.18;
      draw();

      if (Math.abs(dx) > 0.25 || Math.abs(dy) > 0.25) {
        frame = window.requestAnimationFrame(animate);
      } else {
        pointer.x = pointer.targetX;
        pointer.y = pointer.targetY;
        draw();
        frame = 0;
      }
    };

    const onPointerMove = (event: PointerEvent) => {
      pointer.targetX = event.clientX;
      pointer.targetY = event.clientY;
      if (!frame) frame = window.requestAnimationFrame(animate);
    };

    const onPointerLeave = () => {
      pointer.targetX = -1000;
      pointer.targetY = -1000;
      if (!frame) frame = window.requestAnimationFrame(animate);
    };

    const themeObserver = new MutationObserver(() => {
      light = document.documentElement.dataset.theme === 'light';
      draw();
    });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('pointerleave', onPointerLeave);

    return () => {
      themeObserver.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerleave', onPointerLeave);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  return <canvas ref={canvasRef} className="dot-field" aria-hidden="true" />;
}
