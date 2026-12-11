import { create } from 'zustand';

/** Tactics board shared by everyone in the meeting room: freehand strokes and numbered player markers. */
export type BoardTemplate = 'pitch' | 'white' | 'slate';
export const BOARD_TEMPLATES: Record<BoardTemplate, string> = { pitch: 'Sân bóng', white: 'Bảng trắng', slate: 'Bảng đen' };
export const BOARD_COLORS = ['#ffffff', '#ffd23f', '#ff4d4d', '#3d8bff', '#111111', '#3ddc84'] as const;
/** Board coordinates run 0–1600 across and 0–900 down, the canvas size of the projected texture. */
export const BOARD_SIZE = { width: 1600, height: 900 } as const;

export interface BoardStroke {
  id: string;
  /** 'line' is freehand; 'mark' is a numbered player disc at its first point. */
  kind: 'line' | 'mark';
  color: string;
  width: number;
  points: number[];
  label?: string;
  author: string;
}

export type BoardMessage =
  | { t: 'line'; id: string; c: string; w: number; p: number[] }
  | { t: 'mark'; id: string; c: string; p: [number, number]; l: string }
  | { t: 'undo'; id: string }
  | { t: 'clear'; tpl: BoardTemplate }
  | { t: 'ask' }
  | { t: 'state'; tpl: BoardTemplate; strokes: Omit<BoardStroke, 'author'>[] };

interface BoardState {
  template: BoardTemplate;
  strokes: BoardStroke[];
  revision: number;
}

export const useBoardStore = create<BoardState>(() => ({ template: 'pitch', strokes: [], revision: 0 }));

const MAX_STROKES = 600;
const MAX_POINTS = 4000;
const colorPattern = /^#[0-9a-f]{6}$/i;
const idPattern = /^[a-z0-9-]{4,40}$/i;

function isPoints(value: unknown, max: number): value is number[] {
  return Array.isArray(value) && value.length % 2 === 0 && value.length <= max &&
    value.every((n, i) => typeof n === 'number' && Number.isFinite(n) && n >= -20 && n <= (i % 2 ? BOARD_SIZE.height : BOARD_SIZE.width) + 20);
}

function isTemplate(value: unknown): value is BoardTemplate {
  return typeof value === 'string' && Object.hasOwn(BOARD_TEMPLATES, value);
}

export function readBoardMessage(value: unknown): BoardMessage | null {
  if (!value || typeof value !== 'object') return null;
  const msg = value as Record<string, unknown>;
  switch (msg.t) {
    case 'line':
      return typeof msg.id === 'string' && idPattern.test(msg.id) && typeof msg.c === 'string' && colorPattern.test(msg.c) &&
        typeof msg.w === 'number' && msg.w >= 1 && msg.w <= 40 && isPoints(msg.p, 600) ? msg as BoardMessage : null;
    case 'mark':
      return typeof msg.id === 'string' && idPattern.test(msg.id) && typeof msg.c === 'string' && colorPattern.test(msg.c) &&
        isPoints(msg.p, 2) && (msg.p as number[]).length === 2 && typeof msg.l === 'string' && msg.l.length <= 3 ? msg as BoardMessage : null;
    case 'undo':
      return typeof msg.id === 'string' && idPattern.test(msg.id) ? msg as BoardMessage : null;
    case 'clear':
      return isTemplate(msg.tpl) ? msg as BoardMessage : null;
    case 'ask':
      return { t: 'ask' };
    case 'state': {
      if (!isTemplate(msg.tpl) || !Array.isArray(msg.strokes) || msg.strokes.length > MAX_STROKES) return null;
      const strokes = msg.strokes.filter((stroke): stroke is Omit<BoardStroke, 'author'> => {
        if (!stroke || typeof stroke !== 'object') return false;
        const s = stroke as Record<string, unknown>;
        return typeof s.id === 'string' && idPattern.test(s.id) && (s.kind === 'line' || s.kind === 'mark') &&
          typeof s.color === 'string' && colorPattern.test(s.color) && typeof s.width === 'number' && s.width >= 1 && s.width <= 40 &&
          isPoints(s.points, MAX_POINTS) && (s.label === undefined || (typeof s.label === 'string' && s.label.length <= 3));
      });
      return { t: 'state', tpl: msg.tpl, strokes };
    }
    default:
      return null;
  }
}

let sender: ((message: BoardMessage) => void) | null = null;
let answerTimer: number | undefined;

/** The realtime connection registers here; the board stays local when nothing is connected. */
export function setBoardSender(next: ((message: BoardMessage) => void) | null) {
  sender = next;
}

function send(message: BoardMessage) {
  sender?.(message);
}

function apply(author: string, message: BoardMessage) {
  const state = useBoardStore.getState();
  switch (message.t) {
    case 'line': {
      const existing = state.strokes.find((stroke) => stroke.id === message.id);
      if (existing) {
        if (existing.points.length + message.p.length > MAX_POINTS) return;
        const strokes = state.strokes.map((stroke) => stroke === existing ? { ...stroke, points: [...stroke.points, ...message.p] } : stroke);
        useBoardStore.setState({ strokes, revision: state.revision + 1 });
      } else if (state.strokes.length < MAX_STROKES) {
        useBoardStore.setState({
          strokes: [...state.strokes, { id: message.id, kind: 'line', color: message.c, width: message.w, points: [...message.p], author }],
          revision: state.revision + 1,
        });
      }
      return;
    }
    case 'mark':
      if (state.strokes.length >= MAX_STROKES || state.strokes.some((stroke) => stroke.id === message.id)) return;
      useBoardStore.setState({
        strokes: [...state.strokes, { id: message.id, kind: 'mark', color: message.c, width: 1, points: [...message.p], label: message.l, author }],
        revision: state.revision + 1,
      });
      return;
    case 'undo':
      useBoardStore.setState({ strokes: state.strokes.filter((stroke) => stroke.id !== message.id), revision: state.revision + 1 });
      return;
    case 'clear':
      useBoardStore.setState({ strokes: [], template: message.tpl, revision: state.revision + 1 });
      return;
    case 'state':
      // A newcomer adopts the first full board it hears about; a live board is never overwritten.
      if (state.strokes.length) return;
      useBoardStore.setState({ template: message.tpl, strokes: message.strokes.map((stroke) => ({ ...stroke, author })), revision: state.revision + 1 });
      return;
    default:
  }
}

export function receiveBoardMessage(author: string, value: unknown) {
  const message = readBoardMessage(value);
  if (!message) return;
  if (message.t === 'ask') {
    if (!useBoardStore.getState().strokes.length) return;
    // Several people may hold the board; answer after a short random wait and only once.
    window.clearTimeout(answerTimer);
    answerTimer = window.setTimeout(() => {
      const current = useBoardStore.getState();
      send({ t: 'state', tpl: current.template, strokes: current.strokes.map(({ author: _author, ...stroke }) => stroke) });
    }, 120 + Math.random() * 500);
    return;
  }
  if (message.t === 'state') window.clearTimeout(answerTimer);
  apply(author, message);
}

export function postBoardMessage(author: string, message: BoardMessage) {
  apply(author, message);
  send(message);
}

export function requestBoardState() {
  send({ t: 'ask' });
}

export function newBoardId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Draws the background template and every stroke; used by the projector texture and the drawing panel. */
export function drawBoard(ctx: CanvasRenderingContext2D, template: BoardTemplate, strokes: readonly BoardStroke[]) {
  const { width, height } = BOARD_SIZE;
  ctx.save();
  ctx.setTransform(ctx.canvas.width / width, 0, 0, ctx.canvas.height / height, 0, 0);
  if (template === 'pitch') {
    for (let i = 0; i < 10; i += 1) {
      ctx.fillStyle = i % 2 ? '#2f7d43' : '#348a49';
      ctx.fillRect(i * width / 10, 0, width / 10, height);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 4;
    const m = 50;
    ctx.strokeRect(m, m, width - m * 2, height - m * 2);
    ctx.beginPath();
    ctx.moveTo(width / 2, m);
    ctx.lineTo(width / 2, height - m);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, 105, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, 5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fill();
    for (const side of [0, 1]) {
      const x = side ? width - m : m;
      const dir = side ? -1 : 1;
      ctx.strokeRect(side ? x - 230 : x, height / 2 - 220, 230, 440);
      ctx.strokeRect(side ? x - 85 : x, height / 2 - 105, 85, 210);
      ctx.beginPath();
      ctx.arc(x + dir * 165, height / 2, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x + dir * 165, height / 2, 105, side ? Math.PI - 0.93 : -0.93, side ? Math.PI + 0.93 : 0.93);
      ctx.stroke();
      ctx.strokeRect(side ? x : x - 22, height / 2 - 55, 22, 110);
    }
  } else {
    ctx.fillStyle = template === 'white' ? '#f4f5f2' : '#1f2a2c';
    ctx.fillRect(0, 0, width, height);
    if (template === 'slate') {
      ctx.strokeStyle = 'rgba(255,255,255,0.05)';
      ctx.lineWidth = 1;
      for (let x = 0; x < width; x += 80) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke(); }
      for (let y = 0; y < height; y += 80) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke(); }
    }
  }
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const stroke of strokes) {
    const p = stroke.points;
    if (stroke.kind === 'mark') {
      ctx.beginPath();
      ctx.arc(p[0], p[1], 30, 0, Math.PI * 2);
      ctx.fillStyle = stroke.color;
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.stroke();
      ctx.fillStyle = stroke.color === '#ffffff' || stroke.color === '#ffd23f' || stroke.color === '#3ddc84' ? '#111' : '#fff';
      ctx.font = 'bold 30px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(stroke.label ?? '', p[0], p[1] + 1);
      continue;
    }
    if (p.length < 2) continue;
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = stroke.width;
    ctx.beginPath();
    ctx.moveTo(p[0], p[1]);
    if (p.length === 2) ctx.lineTo(p[0] + 0.1, p[1]);
    for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
    ctx.stroke();
  }
  ctx.restore();
}
