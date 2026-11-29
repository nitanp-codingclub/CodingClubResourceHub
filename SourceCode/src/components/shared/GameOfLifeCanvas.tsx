"use client";

import { useEffect, useRef } from "react";

const CELL_SIZE = 8;
const CELL_GAP = 2;
const TICK_INTERVAL_MS = 200;
const POINTER_THROTTLE_MS = 50;
const RANDOM_SEED_DENSITY = 0.025;
const MAX_DPR = 1.5;

type Pattern = readonly (readonly [number, number])[];

const GLIDER_SE: Pattern = [
  [0, 1],
  [1, 2],
  [2, 0],
  [2, 1],
  [2, 2],
];

const GLIDER_SW: Pattern = [
  [0, 1],
  [1, 0],
  [2, 0],
  [2, 1],
  [2, 2],
];

const GLIDER_NE: Pattern = [
  [0, 0],
  [0, 1],
  [0, 2],
  [1, 2],
  [2, 1],
];

const GLIDER_NW: Pattern = [
  [0, 0],
  [0, 1],
  [0, 2],
  [1, 0],
  [2, 1],
];

const GLIDER_VARIANTS: readonly Pattern[] = [
  GLIDER_SE,
  GLIDER_SW,
  GLIDER_NE,
  GLIDER_NW,
];

const LWSS: Pattern = [
  [0, 1],
  [0, 4],
  [1, 0],
  [2, 0],
  [2, 4],
  [3, 0],
  [3, 1],
  [3, 2],
  [3, 3],
];

// Classic 13x13 period-3 Pulsar oscillator
const PULSAR_QUADRANT: Pattern = [
  [0, 2],
  [0, 3],
  [0, 4],
  [2, 0],
  [3, 0],
  [4, 0],
  [2, 5],
  [3, 5],
  [4, 5],
  [5, 2],
  [5, 3],
  [5, 4],
];

const PULSAR: Pattern = (() => {
  const cells: [number, number][] = [];
  for (const [r, c] of PULSAR_QUADRANT) {
    cells.push([r, c]);
    cells.push([r, 12 - c]);
    cells.push([12 - r, c]);
    cells.push([12 - r, 12 - c]);
  }
  return cells;
})();

const R_PENTOMINO: Pattern = [
  [0, 1],
  [0, 2],
  [1, 0],
  [1, 1],
  [2, 1],
];

type ThemePalette = {
  background: string;
  dotColor: string;
  youngCellColor: string;
  matureCellColor: string;
};

type SimulationState = {
  cols: number;
  rows: number;
  grid: Uint8Array;
  nextGrid: Uint8Array;
  age: Uint8Array;
  nextAge: Uint8Array;
};

function parseHexToRgba(hex: string, alpha: number): string | null {
  const clean = hex.trim().replace("#", "");
  if (clean.length === 3) {
    const r = Number.parseInt(clean[0] + clean[0], 16);
    const g = Number.parseInt(clean[1] + clean[1], 16);
    const b = Number.parseInt(clean[2] + clean[2], 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  if (clean.length === 6) {
    const r = Number.parseInt(clean.slice(0, 2), 16);
    const g = Number.parseInt(clean.slice(2, 4), 16);
    const b = Number.parseInt(clean.slice(4, 6), 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  return null;
}

function withAlpha(
  colorValue: string,
  alpha: number,
  fallback: string,
): string {
  const hexRgba = parseHexToRgba(colorValue, alpha);
  if (hexRgba) return hexRgba;

  const rgbMatch = colorValue.match(
    /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i,
  );
  if (rgbMatch) {
    return `rgba(${rgbMatch[1]}, ${rgbMatch[2]}, ${rgbMatch[3]}, ${alpha})`;
  }

  return fallback;
}

function readThemePalette(): ThemePalette {
  const root = document.documentElement;
  const isLight = root.classList.contains("light-theme");
  const styles = getComputedStyle(root);

  const pageBg =
    styles.getPropertyValue("--page-bg").trim() ||
    (isLight ? "#f9f8f6" : "#121212");
  const accent =
    styles.getPropertyValue("--accent").trim() ||
    (isLight ? "#bf573f" : "#d46850");
  const border =
    styles.getPropertyValue("--border").trim() ||
    (isLight ? "#e5e3dc" : "#2c2c2b");
  const muted =
    styles.getPropertyValue("--text-muted").trim() ||
    (isLight ? "#8a8780" : "#706e69");

  return {
    background: pageBg,
    dotColor: withAlpha(
      border,
      isLight ? 0.45 : 0.35,
      isLight ? "rgba(229, 227, 220, 0.45)" : "rgba(44, 44, 43, 0.35)",
    ),
    youngCellColor: withAlpha(
      accent,
      isLight ? 0.18 : 0.22,
      isLight ? "rgba(191, 87, 63, 0.18)" : "rgba(212, 104, 80, 0.22)",
    ),
    matureCellColor: withAlpha(
      muted,
      isLight ? 0.2 : 0.24,
      isLight ? "rgba(138, 135, 128, 0.2)" : "rgba(112, 110, 105, 0.24)",
    ),
  };
}

function stampPattern(
  state: SimulationState,
  pattern: Pattern,
  originRow: number,
  originCol: number,
  initialAge = 1,
): void {
  const { cols, rows, grid, age } = state;
  if (cols === 0 || rows === 0) return;

  for (const [dr, dc] of pattern) {
    const r = (((originRow + dr) % rows) + rows) % rows;
    const c = (((originCol + dc) % cols) + cols) % cols;
    const idx = r * cols + c;
    grid[idx] = 1;
    age[idx] = initialAge;
  }
}

function seedSimulation(state: SimulationState): void {
  const { cols, rows, grid, age } = state;
  grid.fill(0);
  age.fill(0);

  // Sparse ambient random cells for organic background motion
  for (let i = 0; i < grid.length; i++) {
    if (Math.random() < RANDOM_SEED_DENSITY) {
      grid[i] = 1;
      age[i] = Math.random() < 0.35 ? 1 : 3;
    }
  }

  // Classic patterns positioned around the viewport
  if (cols >= 24 && rows >= 20) {
    stampPattern(state, PULSAR, 3, 4, 3);
  }
  if (cols >= 40 && rows >= 36) {
    stampPattern(state, PULSAR, rows - 16, cols - 17, 3);
  }

  if (cols >= 18 && rows >= 14) {
    stampPattern(state, GLIDER_SE, 2, Math.floor(cols * 0.28), 1);
    stampPattern(state, GLIDER_SW, 3, Math.floor(cols * 0.72), 1);
    stampPattern(
      state,
      GLIDER_NE,
      Math.max(2, rows - 8),
      Math.floor(cols * 0.22),
      1,
    );
    stampPattern(
      state,
      GLIDER_NW,
      Math.max(2, rows - 7),
      Math.floor(cols * 0.78),
      1,
    );
    stampPattern(state, LWSS, Math.floor(rows * 0.24), 2, 1);
    stampPattern(
      state,
      R_PENTOMINO,
      Math.floor(rows * 0.7),
      Math.floor(cols * 0.84),
      1,
    );
  }
}

function stepSimulation(state: SimulationState): void {
  const { cols, rows, grid, nextGrid, age, nextAge } = state;

  for (let r = 0; r < rows; r++) {
    const rAbove = (r - 1 + rows) % rows;
    const rBelow = (r + 1) % rows;
    const rowOffset = r * cols;
    const aboveOffset = rAbove * cols;
    const belowOffset = rBelow * cols;

    for (let c = 0; c < cols; c++) {
      const cLeft = (c - 1 + cols) % cols;
      const cRight = (c + 1) % cols;

      const neighbors =
        grid[aboveOffset + cLeft] +
        grid[aboveOffset + c] +
        grid[aboveOffset + cRight] +
        grid[rowOffset + cLeft] +
        grid[rowOffset + cRight] +
        grid[belowOffset + cLeft] +
        grid[belowOffset + c] +
        grid[belowOffset + cRight];

      const idx = rowOffset + c;
      const alive = grid[idx] === 1;

      if (alive && (neighbors === 2 || neighbors === 3)) {
        nextGrid[idx] = 1;
        nextAge[idx] = Math.min(6, age[idx] + 1);
      } else if (!alive && neighbors === 3) {
        nextGrid[idx] = 1;
        nextAge[idx] = 1;
      } else {
        nextGrid[idx] = 0;
        nextAge[idx] = 0;
      }
    }
  }

  state.grid = nextGrid;
  state.nextGrid = grid;
  state.age = nextAge;
  state.nextAge = age;
}

function drawSimulation(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: SimulationState,
  palette: ThemePalette,
): void {
  ctx.fillStyle = palette.background;
  ctx.fillRect(0, 0, width, height);

  const { cols, rows, grid, age } = state;
  const cellDrawSize = CELL_SIZE - CELL_GAP;

  // Faint lattice dots so the grid reads cleanly even in empty regions
  ctx.fillStyle = palette.dotColor;
  for (let r = 0; r < rows; r++) {
    const y = r * CELL_SIZE + Math.floor(CELL_SIZE / 2);
    for (let c = 0; c < cols; c++) {
      if (grid[r * cols + c] === 0) {
        const x = c * CELL_SIZE + Math.floor(CELL_SIZE / 2);
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  // Draw mature cells in one batch
  ctx.fillStyle = palette.matureCellColor;
  for (let r = 0; r < rows; r++) {
    const y = r * CELL_SIZE + 1;
    const rowOffset = r * cols;
    for (let c = 0; c < cols; c++) {
      const idx = rowOffset + c;
      if (grid[idx] === 1 && age[idx] >= 3) {
        ctx.fillRect(c * CELL_SIZE + 1, y, cellDrawSize, cellDrawSize);
      }
    }
  }

  // Draw newly born / young cells in accent tint
  ctx.fillStyle = palette.youngCellColor;
  for (let r = 0; r < rows; r++) {
    const y = r * CELL_SIZE + 1;
    const rowOffset = r * cols;
    for (let c = 0; c < cols; c++) {
      const idx = rowOffset + c;
      if (grid[idx] === 1 && age[idx] < 3) {
        ctx.fillRect(c * CELL_SIZE + 1, y, cellDrawSize, cellDrawSize);
      }
    }
  }
}

function createState(cols: number, rows: number): SimulationState {
  const size = cols * rows;
  return {
    cols,
    rows,
    grid: new Uint8Array(size),
    nextGrid: new Uint8Array(size),
    age: new Uint8Array(size),
    nextAge: new Uint8Array(size),
  };
}

export function GameOfLifeCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;

    const reducedMotionQuery = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    );
    let prefersReducedMotion = reducedMotionQuery.matches;

    let viewportWidth = window.innerWidth;
    let viewportHeight = window.innerHeight;
    let palette = readThemePalette();
    let state = createState(0, 0);
    let animationFrameId: number | null = null;
    let lastTickTime = 0;
    let lastPointerSpawnTime = 0;
    let lastHoverCellKey = "";

    const configureCanvasAndGrid = (isInitial: boolean): void => {
      viewportWidth = canvas.clientWidth || window.innerWidth;
      viewportHeight = canvas.clientHeight || window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);

      canvas.width = Math.max(1, Math.floor(viewportWidth * dpr));
      canvas.height = Math.max(1, Math.floor(viewportHeight * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const nextCols = Math.max(1, Math.ceil(viewportWidth / CELL_SIZE));
      const nextRows = Math.max(1, Math.ceil(viewportHeight / CELL_SIZE));

      if (isInitial || state.cols === 0 || state.rows === 0) {
        state = createState(nextCols, nextRows);
        seedSimulation(state);
      } else if (nextCols !== state.cols || nextRows !== state.rows) {
        const resized = createState(nextCols, nextRows);
        const copyCols = Math.min(state.cols, nextCols);
        const copyRows = Math.min(state.rows, nextRows);

        for (let r = 0; r < copyRows; r++) {
          for (let c = 0; c < copyCols; c++) {
            const oldIdx = r * state.cols + c;
            const newIdx = r * nextCols + c;
            resized.grid[newIdx] = state.grid[oldIdx];
            resized.age[newIdx] = state.age[oldIdx];
          }
        }

        // Lightly populate newly expanded edges so growing the window stays lively
        for (let r = 0; r < nextRows; r++) {
          for (let c = 0; c < nextCols; c++) {
            if (r >= state.rows || c >= state.cols) {
              if (Math.random() < RANDOM_SEED_DENSITY) {
                const idx = r * nextCols + c;
                resized.grid[idx] = 1;
                resized.age[idx] = 1;
              }
            }
          }
        }

        state = resized;
      }

      drawSimulation(ctx, viewportWidth, viewportHeight, state, palette);
    };

    const renderFrame = (): void => {
      drawSimulation(ctx, viewportWidth, viewportHeight, state, palette);
    };

    const tick = (now: number): void => {
      if (!document.hidden && !prefersReducedMotion) {
        if (lastTickTime === 0) {
          lastTickTime = now;
        } else if (now - lastTickTime >= TICK_INTERVAL_MS) {
          lastTickTime = now;
          stepSimulation(state);
          renderFrame();
        }
      }
      animationFrameId = window.requestAnimationFrame(tick);
    };

    const handleResize = (): void => {
      configureCanvasAndGrid(false);
    };

    const handleThemeChange = (): void => {
      palette = readThemePalette();
      renderFrame();
    };

    const handleVisibilityChange = (): void => {
      if (!document.hidden) {
        lastTickTime = performance.now();
      }
    };

    const handleReducedMotionChange = (event: MediaQueryListEvent): void => {
      prefersReducedMotion = event.matches;
      lastTickTime = performance.now();
    };

    const isInteractiveTarget = (target: EventTarget | null): boolean =>
      target instanceof Element &&
      Boolean(
        target.closest(
          "a, button, input, select, textarea, [role='button'], header",
        ),
      );

    const handlePointerMove = (event: PointerEvent): void => {
      if (isInteractiveTarget(event.target)) return;
      const now = performance.now();
      if (now - lastPointerSpawnTime < POINTER_THROTTLE_MS) return;

      const col = Math.floor(event.clientX / CELL_SIZE);
      const row = Math.floor(event.clientY / CELL_SIZE);
      const key = `${row}:${col}`;
      if (key === lastHoverCellKey) return;

      lastHoverCellKey = key;
      lastPointerSpawnTime = now;

      // Spawn a subtle 2-cell seed near the pointer
      stampPattern(
        state,
        [
          [0, 0],
          [0, 1],
          [1, 0],
        ],
        row,
        col,
        1,
      );
      renderFrame();
    };

    const handlePointerDown = (event: PointerEvent): void => {
      if (isInteractiveTarget(event.target)) return;
      const col = Math.floor(event.clientX / CELL_SIZE);
      const row = Math.floor(event.clientY / CELL_SIZE);
      const variant =
        GLIDER_VARIANTS[Math.floor(Math.random() * GLIDER_VARIANTS.length)];

      stampPattern(state, variant, row - 1, col - 1, 1);
      renderFrame();
    };

    configureCanvasAndGrid(true);
    animationFrameId = window.requestAnimationFrame(tick);

    const themeObserver = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.attributeName === "class") {
          handleThemeChange();
          break;
        }
      }
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    const handleStorage = (event: StorageEvent): void => {
      if (event.key === "hms-theme") {
        handleThemeChange();
      }
    };

    window.addEventListener("resize", handleResize);
    window.addEventListener("storage", handleStorage);
    window.addEventListener("pointermove", handlePointerMove, {
      passive: true,
    });
    window.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    reducedMotionQuery.addEventListener("change", handleReducedMotionChange);

    return () => {
      if (animationFrameId !== null) {
        window.cancelAnimationFrame(animationFrameId);
      }
      themeObserver.disconnect();
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      reducedMotionQuery.removeEventListener(
        "change",
        handleReducedMotionChange,
      );
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    >
      <canvas className="h-full w-full" ref={canvasRef} />
    </div>
  );
}
