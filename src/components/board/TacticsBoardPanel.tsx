import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Eraser, PenLine, Shirt, Undo2, X } from 'lucide-react';
import { useAuthStore } from '../../stores/useAuthStore';
import {
  BOARD_COLORS, BOARD_SIZE, BOARD_TEMPLATES, drawBoard, newBoardId, postBoardMessage, useBoardStore, type BoardTemplate,
} from '../../stores/useBoardStore';
import { standFromLodgeFurniture, useWalkStore } from '../../stores/useWalkStore';

const WIDTHS = [4, 8, 16] as const;
type Tool = 'pen' | 'mark';

/** Drawing panel for whoever stands at the meeting-room screen; every stroke is shared live. */
export function TacticsBoardPanel() {
  const presenting = useWalkStore((state) => state.localPose?.floor === 10 && state.localPose.furniture === 'board');
  if (!presenting) return null;
  return <BoardPanel />;
}

function BoardPanel() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const revision = useBoardStore((state) => state.revision);
  const template = useBoardStore((state) => state.template);
  const me = useAuthStore((state) => state.currentMember?.id ?? 'me');
  const [color, setColor] = useState<string>(BOARD_COLORS[1]);
  const [width, setWidth] = useState<number>(WIDTHS[1]);
  const [tool, setTool] = useState<Tool>('pen');
  const mine = useRef<string[]>([]);
  const markCount = useRef(0);
  const live = useRef<{ id: string; pointer: number; pending: number[]; timer?: number } | null>(null);

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    const { strokes } = useBoardStore.getState();
    drawBoard(ctx, template, strokes);
  }, [revision, template]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') standFromLodgeFurniture();
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        undo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const toBoard = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return [
      Math.round((event.clientX - rect.left) / rect.width * BOARD_SIZE.width),
      Math.round((event.clientY - rect.top) / rect.height * BOARD_SIZE.height),
    ] as const;
  };

  const flush = () => {
    const stroke = live.current;
    if (!stroke || !stroke.pending.length) return;
    postBoardMessage(me, { t: 'line', id: stroke.id, c: color, w: width, p: stroke.pending });
    stroke.pending = [];
  };

  const down = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const [x, y] = toBoard(event);
    if (tool === 'mark') {
      const id = newBoardId();
      markCount.current = markCount.current % 11 + 1;
      postBoardMessage(me, { t: 'mark', id, c: color, p: [x, y], l: String(markCount.current) });
      mine.current.push(id);
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    const id = newBoardId();
    mine.current.push(id);
    live.current = { id, pointer: event.pointerId, pending: [x, y] };
    flush();
    live.current.timer = window.setInterval(flush, 60);
  };

  const move = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const stroke = live.current;
    if (!stroke || stroke.pointer !== event.pointerId) return;
    const [x, y] = toBoard(event);
    stroke.pending.push(x, y);
  };

  const up = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const stroke = live.current;
    if (!stroke || stroke.pointer !== event.pointerId) return;
    window.clearInterval(stroke.timer);
    flush();
    live.current = null;
  };

  const undo = () => {
    const id = mine.current.pop();
    if (id) postBoardMessage(me, { t: 'undo', id });
  };

  const clear = (next: BoardTemplate) => {
    mine.current = [];
    markCount.current = 0;
    postBoardMessage(me, { t: 'clear', tpl: next });
  };

  return <section role="dialog" aria-modal="false" aria-labelledby="tactics-title"
    className="fixed inset-x-2 top-16 bottom-24 z-30 mx-auto flex max-w-5xl flex-col gap-2 rounded-2xl border border-ivory/15 bg-[#14201f]/95 p-3 text-ivory shadow-hearth backdrop-blur md:inset-x-6">
    <header className="flex flex-wrap items-center gap-2">
      <h2 id="tactics-title" className="mr-auto text-lg font-bold">Bảng chiến thuật</h2>
      <div className="flex items-center gap-1" role="group" aria-label="Công cụ">
        <button type="button" aria-pressed={tool === 'pen'} onClick={() => setTool('pen')} className="hearth-pill flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs aria-pressed:border-campfire aria-pressed:text-campfire-glow"><PenLine size={15} aria-hidden="true" /> Bút</button>
        <button type="button" aria-pressed={tool === 'mark'} onClick={() => setTool('mark')} className="hearth-pill flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs aria-pressed:border-campfire aria-pressed:text-campfire-glow"><Shirt size={15} aria-hidden="true" /> Cầu thủ</button>
      </div>
      <div className="flex items-center gap-1" role="group" aria-label="Màu">
        {BOARD_COLORS.map((value) => <button key={value} type="button" aria-label={`Màu ${value}`} aria-pressed={color === value} onClick={() => setColor(value)}
          className="h-7 w-7 rounded-full border-2 border-ivory/25 aria-pressed:border-campfire aria-pressed:ring-2 aria-pressed:ring-campfire/60" style={{ background: value }} />)}
      </div>
      <div className="flex items-center gap-1" role="group" aria-label="Độ dày nét">
        {WIDTHS.map((value) => <button key={value} type="button" aria-label={`Nét ${value}`} aria-pressed={width === value} onClick={() => setWidth(value)}
          className="hearth-pill grid h-8 w-8 place-items-center rounded-full aria-pressed:border-campfire">
          <span className="rounded-full bg-ivory" style={{ width: value / 1.6 + 2, height: value / 1.6 + 2 }} />
        </button>)}
      </div>
      <button type="button" onClick={undo} className="hearth-pill flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs"><Undo2 size={15} aria-hidden="true" /> Hoàn tác</button>
      <button type="button" aria-label="Đóng bảng và đứng dậy" onClick={() => standFromLodgeFurniture()} className="hearth-pill grid h-8 w-8 place-items-center rounded-full"><X size={17} aria-hidden="true" /></button>
    </header>
    <div className="relative min-h-0 flex-1">
      <canvas ref={canvas} width={1280} height={720} aria-label="Bảng vẽ, kéo chuột để vẽ" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        className="absolute inset-0 m-auto max-h-full max-w-full cursor-crosshair touch-none rounded-lg shadow-lg" style={{ aspectRatio: '16 / 9' }} />
    </div>
    <footer className="flex flex-wrap items-center gap-1.5 text-xs">
      <span className="mr-1 text-ivory/70">Nền bảng:</span>
      {(Object.keys(BOARD_TEMPLATES) as BoardTemplate[]).map((value) => <button key={value} type="button" aria-pressed={template === value}
        onClick={() => clear(value)} className="hearth-pill rounded-full px-2.5 py-1 aria-pressed:border-campfire aria-pressed:text-campfire-glow">{BOARD_TEMPLATES[value]}</button>)}
      <button type="button" onClick={() => clear(template)} className="hearth-pill ml-auto flex items-center gap-1 rounded-full px-2.5 py-1"><Eraser size={14} aria-hidden="true" /> Xóa bảng</button>
      <span className="w-full text-ivory/60 md:w-auto">Mọi người trong phòng họp thấy nét vẽ ngay trên màn chiếu. Esc để rời bảng.</span>
    </footer>
  </section>;
}
