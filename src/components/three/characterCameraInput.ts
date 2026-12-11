interface CharacterCameraInput {
  wide: () => boolean;
  walking: () => boolean;
  rotate: (x: number, y: number, touch: boolean) => void;
  pan: (x: number, y: number) => void;
  zoom: (factor: number) => void;
  jump: () => void;
  cycle: () => void;
}

interface TrackedPointer {
  x: number;
  y: number;
  originX: number;
  originY: number;
  started: number;
  touch: boolean;
  panning: boolean;
}

export function bindCharacterCamera(canvas: HTMLCanvasElement, input: CharacterCameraInput) {
  const pointers = new Map<number, TrackedPointer>();
  let dual: { started: number; moved: boolean } | null = null;
  let lastTap: { x: number; y: number; time: number } | null = null;

  function start(event: PointerEvent) {
    const touch = event.pointerType === 'touch';
    const panning = !touch && input.wide() && (event.button === 2 || event.shiftKey);
    if ((!panning && event.button !== 0) || (!touch && pointers.size) || pointers.size >= 2) return;
    pointers.set(event.pointerId, {
      x: event.clientX, y: event.clientY, originX: event.clientX, originY: event.clientY,
      started: performance.now(), touch, panning,
    });
    if (touch && pointers.size === 2) {
      dual = { started: performance.now(), moved: false };
      lastTap = null;
    }
    canvas.setPointerCapture(event.pointerId);
  }

  function move(event: PointerEvent) {
    const point = pointers.get(event.pointerId);
    if (!point) return;
    const dx = event.clientX - point.x;
    const dy = event.clientY - point.y;
    if (dual) {
      const other = [...pointers.values()].find((item) => item !== point);
      if (Math.hypot(event.clientX - point.originX, event.clientY - point.originY) > 9) dual.moved = true;
      if (other && dual.moved && input.wide()) {
        const initial = Math.hypot(point.x - other.x, point.y - other.y);
        const next = Math.hypot(event.clientX - other.x, event.clientY - other.y);
        if (initial > 10 && next > 10) input.zoom(initial / next);
      }
    } else if (point.panning) input.pan(dx, dy);
    else input.rotate(dx, dy, point.touch);
    point.x = event.clientX;
    point.y = event.clientY;
  }

  function end(event: PointerEvent) {
    const point = pointers.get(event.pointerId);
    if (!point) return;
    pointers.delete(event.pointerId);
    const now = performance.now();
    if (dual) {
      if (event.type !== 'pointerup') dual.moved = true;
      if (pointers.size === 0) {
        if (!dual.moved && now - dual.started < 320 && input.walking()) input.cycle();
        dual = null;
      }
      return;
    }
    if (!point.touch || !input.walking() || event.type !== 'pointerup' ||
      now - point.started > 260 || Math.hypot(point.x - point.originX, point.y - point.originY) > 9) return;

    if (lastTap && now - lastTap.time < 300 && Math.hypot(point.x - lastTap.x, point.y - lastTap.y) < 36) {
      lastTap = null;
      input.jump();
    } else {
      lastTap = { x: point.x, y: point.y, time: now };
    }
  }

  function wheel(event: WheelEvent) {
    if (!input.wide()) return;
    event.preventDefault();
    const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 480 : 1);
    input.zoom(Math.exp(Math.max(-350, Math.min(350, pixels)) * 0.0016));
  }

  function contextMenu(event: MouseEvent) {
    if (input.wide()) event.preventDefault();
  }

  canvas.addEventListener('pointerdown', start);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('lostpointercapture', end);
  canvas.addEventListener('wheel', wheel, { passive: false });
  canvas.addEventListener('contextmenu', contextMenu);
  return () => {
    canvas.removeEventListener('pointerdown', start);
    canvas.removeEventListener('pointermove', move);
    canvas.removeEventListener('pointerup', end);
    canvas.removeEventListener('pointercancel', end);
    canvas.removeEventListener('lostpointercapture', end);
    canvas.removeEventListener('wheel', wheel);
    canvas.removeEventListener('contextmenu', contextMenu);
    for (const id of pointers.keys()) if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  };
}
