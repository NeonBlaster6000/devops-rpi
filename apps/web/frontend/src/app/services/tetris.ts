import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';

export type PieceType = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L';
export type Cell = '' | PieceType;
export type GameStatus = 'idle' | 'playing' | 'paused' | 'gameover';

interface Piece {
  type: PieceType;
  shape: number[][];
  x: number;
  y: number;
}

const ROWS = 20;
const COLS = 10;
const LINE_POINTS = [0, 100, 300, 500, 800];

const SHAPES: Record<PieceType, number[][]> = {
  I: [[1, 1, 1, 1]],
  O: [
    [1, 1],
    [1, 1],
  ],
  T: [
    [0, 1, 0],
    [1, 1, 1],
  ],
  S: [
    [0, 1, 1],
    [1, 1, 0],
  ],
  Z: [
    [1, 1, 0],
    [0, 1, 1],
  ],
  J: [
    [1, 0, 0],
    [1, 1, 1],
  ],
  L: [
    [0, 0, 1],
    [1, 1, 1],
  ],
};

const PIECE_TYPES = Object.keys(SHAPES) as PieceType[];

function emptyBoard(): Cell[][] {
  return Array.from({ length: ROWS }, () => Array<Cell>(COLS).fill(''));
}

function randomPieceType(): PieceType {
  return PIECE_TYPES[Math.floor(Math.random() * PIECE_TYPES.length)];
}

function rotateClockwise(matrix: number[][]): number[][] {
  return matrix[0].map((_, col) => matrix.map(row => row[col]).reverse());
}

@Injectable({
  providedIn: 'root',
})
export class Tetris {
  private readonly lockedBoard = signal<Cell[][]>(emptyBoard());
  private readonly activePiece = signal<Piece | null>(null);
  private readonly _score = signal(0);
  private readonly _lines = signal(0);
  private readonly _status = signal<GameStatus>('idle');
  private readonly _nextType = signal<PieceType>(randomPieceType());
  private intervalId: ReturnType<typeof setInterval> | null = null;

  // Read-only signals exposed to components
  readonly score = this._score.asReadonly();
  readonly lines = this._lines.asReadonly();
  readonly status = this._status.asReadonly();
  readonly nextType = this._nextType.asReadonly();

  // Computed signals recalculate automatically when dependencies change
  readonly level = computed(() => Math.floor(this._lines() / 10) + 1);
  readonly nextShape = computed(() => SHAPES[this._nextType()]);

  readonly board = computed<Cell[][]>(() => {
    const grid = this.lockedBoard().map(row => [...row]);
    const piece = this.activePiece();
    if (!piece) return grid;

    for (let r = 0; r < piece.shape.length; r++) {
      for (let c = 0; c < piece.shape[r].length; c++) {
        if (piece.shape[r][c]) {
          const y = piece.y + r;
          const x = piece.x + c;
          if (y >= 0 && y < ROWS && x >= 0 && x < COLS) {
            grid[y][x] = piece.type;
          }
        }
      }
    }
    return grid;
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stopLoop());
  }

  start(): void {
    this.stopLoop();
    this.lockedBoard.set(emptyBoard());
    this._score.set(0);
    this._lines.set(0);
    this._nextType.set(randomPieceType());
    this._status.set('playing');
    this.spawnPiece();
    this.restartLoop();
  }

  togglePause(): void {
    if (this._status() === 'playing') {
      this._status.set('paused');
      this.stopLoop();
    } else if (this._status() === 'paused') {
      this._status.set('playing');
      this.restartLoop();
    }
  }

  move(dx: number): void {
    if (this._status() !== 'playing') return;
    const piece = this.activePiece();
    if (!piece) return;

    if (!this.collides(piece.shape, piece.x + dx, piece.y)) {
      this.activePiece.set({ ...piece, x: piece.x + dx });
    }
  }

  rotate(): void {
    if (this._status() !== 'playing') return;
    const piece = this.activePiece();
    if (!piece) return;

    const rotated = rotateClockwise(piece.shape);
    for (const kick of [0, -1, 1, -2, 2]) {
      if (!this.collides(rotated, piece.x + kick, piece.y)) {
        this.activePiece.set({ ...piece, shape: rotated, x: piece.x + kick });
        return;
      }
    }
  }

  stepDown(): void {
    if (this._status() !== 'playing') return;
    const piece = this.activePiece();
    if (!piece) return;

    if (!this.collides(piece.shape, piece.x, piece.y + 1)) {
      this.activePiece.set({ ...piece, y: piece.y + 1 });
    } else {
      this.lockPiece();
    }
  }

  hardDrop(): void {
    if (this._status() !== 'playing') return;
    const piece = this.activePiece();
    if (!piece) return;

    let y = piece.y;
    while (!this.collides(piece.shape, piece.x, y + 1)) {
      y++;
    }
    this.activePiece.set({ ...piece, y });
    this.lockPiece();
  }

  private spawnPiece(): void {
    const type = this._nextType();
    this._nextType.set(randomPieceType());
    const shape = SHAPES[type];
    const piece: Piece = {
      type,
      shape,
      x: Math.floor((COLS - shape[0].length) / 2),
      y: 0,
    };

    if (this.collides(piece.shape, piece.x, piece.y)) {
      this.activePiece.set(null);
      this._status.set('gameover');
      this.stopLoop();
      return;
    }
    this.activePiece.set(piece);
  }

  private lockPiece(): void {
    const piece = this.activePiece();
    if (!piece) return;

    const nextBoard = this.lockedBoard().map(row => [...row]);
    for (let r = 0; r < piece.shape.length; r++) {
      for (let c = 0; c < piece.shape[r].length; c++) {
        if (piece.shape[r][c]) {
          const y = piece.y + r;
          const x = piece.x + c;
          if (y >= 0 && y < ROWS && x >= 0 && x < COLS) {
            nextBoard[y][x] = piece.type;
          }
        }
      }
    }

    const remaining = nextBoard.filter(row => row.some(cell => cell === ''));
    const cleared = ROWS - remaining.length;
    while (remaining.length < ROWS) {
      remaining.unshift(Array<Cell>(COLS).fill(''));
    }

    const previousLevel = this.level();
    this.lockedBoard.set(remaining);

    if (cleared > 0) {
      this._lines.update(n => n + cleared);
      this._score.update(s => s + LINE_POINTS[cleared] * this.level());
      if (this.level() !== previousLevel) {
        this.restartLoop();
      }
    }

    this.spawnPiece();
  }

  private collides(shape: number[][], x: number, y: number): boolean {
    const grid = this.lockedBoard();
    for (let r = 0; r < shape.length; r++) {
      for (let c = 0; c < shape[r].length; c++) {
        if (!shape[r][c]) continue;
        const nx = x + c;
        const ny = y + r;
        if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
        if (ny >= 0 && grid[ny][nx] !== '') return true;
      }
    }
    return false;
  }

  private restartLoop(): void {
    this.stopLoop();
    const delayMs = Math.max(120, 800 - (this.level() - 1) * 70);
    this.intervalId = setInterval(() => this.stepDown(), delayMs);
  }

  private stopLoop(): void {
    if (this.intervalId !== null) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }
}
