import {bindGameWorkspace} from './game-workspace.ts';
import {SynthAudio} from '../audio/synth.ts';
import {SnakeSession, gardenConfig, type DirectionName, type Mode, type Speed} from '../model/snake.ts';
import {decodeSave, encodeSave, sessionFromSave} from '../model/save.ts';

interface FileInfo {
  data: Uint8Array;
  version: string;
  status?: string;
  bytes?: number;
}

interface FileContext {
  owner: string;
  valid(): boolean;
  path(value: string): string;
  name(value: string): string;
  files: {
    read(path: string): Promise<FileInfo>;
    write(path: string, data: Uint8Array | string, expected: string | null): Promise<FileInfo>;
    stat?(path: string): Promise<FileInfo>;
    subscribe?(callback: () => void): () => void;
  };
}

interface Host {
  session?(): unknown;
  signal: AbortSignal;
  w?: {
    title?: string;
    snakeGarden?: {dirty: boolean};
    ownerSub?: string;
    launchContext?: {version: 1; storage: 'mirror'; path: string; owner: string};
  };
  ui: {
    make(tag: string, className?: string, text?: string): HTMLElement;
    confirm?(message: string, options?: unknown): Promise<boolean>;
  };
  storage: {
    signedInSubject(): string | null;
    workspaceOwner?(): string | null;
    workspaceMirrorContext?(): ReturnType<Host['storage']['mirrorFileContext']>;
    mirrorFileContext(): Promise<FileContext>;
    pickFile?(options: unknown): Promise<string | null>;
    pickFolder?(options: unknown): Promise<string | null>;
  };
}

export interface ViewHandle {
  dispose(): void;
}

export interface SnakeLayoutMetrics {
  w: number;
  h: number;
  dpr: number;
  cellSize: number;
  boardW: number;
  boardH: number;
  offsetX: number;
  offsetY: number;
  targetBufW: number;
  targetBufH: number;
  tier: 'phone' | 'desktop' | '4k';
}

export function computeLayout(containerW: number, containerH: number, gridCols: number, gridRows: number, dpr = 1): SnakeLayoutMetrics {
  const measuredW = Math.max(240, Math.floor(containerW || 512));
  const measuredH = Math.max(240, Math.floor(containerH || 512));
  const effectiveDpr = Math.min(dpr || 1, 4);
  const cellW = Math.floor((measuredW - 16) / gridCols);
  const cellH = Math.floor((measuredH - 16) / gridRows);
  const cellSize = Math.max(8, Math.min(cellW, cellH));
  const boardW = cellSize * gridCols;
  const boardH = cellSize * gridRows;
  const offsetX = Math.floor((measuredW - boardW) / 2);
  const offsetY = Math.floor((measuredH - boardH) / 2);
  const targetBufW = Math.round(measuredW * effectiveDpr);
  const targetBufH = Math.round(measuredH * effectiveDpr);
  const tier = measuredW < 768 ? 'phone' : (measuredW >= 2560 || (measuredW >= 1920 && effectiveDpr >= 2)) ? '4k' : 'desktop';
  return { w: measuredW, h: measuredH, dpr: effectiveDpr, cellSize, boardW, boardH, offsetX, offsetY, targetBufW, targetBufH, tier };
}

const COLORS = {
  standard: {field: '#20362a', grid: 'rgba(49, 75, 59, 0.4)', rock: '#493f46', head: '#f2d760', body: '#65c777', food: '#f26b68'},
  high: {field: '#090d0a', grid: 'rgba(255, 255, 255, 0.4)', rock: '#777077', head: '#ffff6e', body: '#69ff8a', food: '#ff7777'},
};

function seed(): string {
  const bytes = new Uint32Array(2);
  crypto.getRandomValues(bytes);
  return `${bytes[0]}-${bytes[1]}`;
}

function makeButton(doc: Document, label: string, onClick: () => void): HTMLButtonElement {
  const button = doc.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.setAttribute('aria-label', label);
  button.addEventListener('click', onClick);
  return button;
}

export async function startView(container: HTMLElement, signal: AbortSignal, host: Host): Promise<ViewHandle> {
  const doc = container.ownerDocument;
  const gameFiles = bindGameWorkspace(host);
  const owner = gameFiles.owner;
  if (!owner || !gameFiles.valid()) throw new Error('An active WebOS session is required to play.');
  const state = host.w?.snakeGarden ?? {dirty: false};
  if (host.w) {
    host.w.snakeGarden = state;
    host.w.ownerSub = owner;
  }
  const audio = new SynthAudio();
  let session = new SnakeSession(seed(), 'campaign', 0);
  session.speed = 2;
  session.pause();
  let disposed = false;
  let busy = false;
  let dirty = false;
  let revision = 0;
  let savedPath: string | null = null;
  let savedVersion: string | null = null;
  let watchSerial = 0;
  let unwatch = () => {};
  let lastSummary = '';
  let lastScore = 0;
  let swipe: {id: number; x: number; y: number} | null = null;

  const valid = () => !disposed && !signal.aborted && container.isConnected && gameFiles.valid();
  const make = (tag: string, className = '', text = '') => {
    const element = doc.createElement(tag);
    element.className = className;
    if (text) element.textContent = text;
    return element;
  };
  const setDirty = (value: boolean) => {
    dirty = value;
    state.dirty = value;
  };
  const mark = () => {
    setDirty(true);
    revision += 1;
  };

  const header = make('div', 'snake-header');
  const modeLabel = make('label', 'snake-field', 'Mode ');
  const mode = doc.createElement('select');
  mode.setAttribute('aria-label', 'Game mode');
  for (const [value, label] of [['campaign', 'Campaign'], ['classic', 'Classic endless']] as const) {
    const option = doc.createElement('option');
    option.value = value;
    option.textContent = label;
    mode.append(option);
  }
  modeLabel.append(mode);
  const gardenLabel = make('label', 'snake-field', 'Garden ');
  const garden = doc.createElement('select');
  garden.setAttribute('aria-label', 'Garden');
  for (let i = 0; i < 6; i += 1) {
    const option = doc.createElement('option');
    option.value = String(i);
    option.textContent = `Garden ${i + 1} · goal ${gardenConfig(i).goal}`;
    garden.append(option);
  }
  gardenLabel.append(garden);
  const speedLabel = make('label', 'snake-field', 'Speed ');
  const speed = doc.createElement('select');
  speed.setAttribute('aria-label', 'Speed');
  for (const value of [1, 2, 3] as const) {
    const option = doc.createElement('option');
    option.value = String(value);
    option.textContent = ['Slow', 'Normal', 'Fast'][value - 1];
    speed.append(option);
  }
  speed.value = '2';
  speedLabel.append(speed);
  const summary = make('div', 'snake-summary', 'Ready. Start a garden.');
  header.append(modeLabel, gardenLabel, speedLabel);

  const actions = make('div', 'snake-actions');
  const start = makeButton(doc, 'Start game', () => void startGame());
  const pause = makeButton(doc, 'Resume', togglePause);
  const openButton = makeButton(doc, 'Open', () => void open());
  const saveButton = makeButton(doc, 'Save', () => void save());
  actions.append(start, pause, openButton, saveButton);

  const play = make('div', 'snake-play');
  const board = make('div', 'snake-board');
  board.tabIndex = 0;
  board.setAttribute('aria-label', 'Snake Garden board. Arrow keys or W A S D turn; P pauses.');
  const guide = make('aside', 'snake-guide');
  const guideArt = make('div', 'snake-guide-art');
  guideArt.setAttribute('aria-hidden', 'true');
  guideArt.innerHTML = '<span class="snake-sprout">◆</span><span class="snake-face"><i></i><i></i></span><span class="snake-pot"></span>';
  const guideLabel = make('div', 'snake-guide-label', 'Garden guide');
  const guideNote = make('div', 'snake-rive-pending', 'Rive artwork pending; procedural guide shown.');
  const goal = make('div', 'snake-goal');
  guide.append(guideArt, guideLabel, guideNote, goal);
  const side = make('div', 'snake-side');
  play.append(board, side);

  const dpad = make('div', 'snake-dpad');
  const directionButton = (label: string, direction: DirectionName) => {
    const button = makeButton(doc, label, () => turn(direction));
    button.className = 'snake-direction snake-' + direction;
    return button;
  };
  dpad.append(
    make('span', 'snake-dpad-spacer'),
    directionButton('▲ Up', 'up'),
    make('span', 'snake-dpad-spacer'),
    directionButton('◀ Left', 'left'),
    make('span', 'snake-dpad-center'),
    directionButton('Right ▶', 'right'),
    make('span', 'snake-dpad-spacer'),
    directionButton('▼ Down', 'down'),
    make('span', 'snake-dpad-spacer'),
  );

  const settings = doc.createElement('details');
  settings.className = 'snake-settings';
  const settingsSummary = make('summary', '', 'Settings');
  const contrastLabel = make('label', 'snake-setting', 'High contrast ');
  const contrast = doc.createElement('input');
  contrast.type = 'checkbox';
  contrast.setAttribute('aria-label', 'High contrast');
  contrastLabel.prepend(contrast);
  const motionLabel = make('label', 'snake-setting', 'Reduce motion ');
  const motion = doc.createElement('input');
  motion.type = 'checkbox';
  motion.setAttribute('aria-label', 'Reduce motion');
  motionLabel.prepend(motion);
  const soundLabel = make('label', 'snake-setting', 'Sound ');
  const sound = doc.createElement('input');
  sound.type = 'checkbox';
  sound.setAttribute('aria-label', 'Sound');
  soundLabel.prepend(sound);
  const volumeLabel = make('label', 'snake-setting', 'Volume ');
  const volume = doc.createElement('input');
  volume.type = 'range';
  volume.min = '0';
  volume.max = '100';
  volume.step = '5';
  volume.value = '35';
  volume.setAttribute('aria-label', 'Volume');
  volumeLabel.append(volume);
  settings.append(settingsSummary, contrastLabel, motionLabel, soundLabel, volumeLabel);

  const help = doc.createElement('details');
  help.className = 'snake-help';
  help.append(
    make('summary', '', 'How to play'),
    make('p', '', 'Use the direction buttons, swipe the board, or use arrow keys/WASD. One turn is queued per movement tick. Eat seedlings to grow and reach the garden goal. The tail may move into its old cell, but rocks and collision end the round.'),
  );

  const saveDetails = doc.createElement('details');
  saveDetails.className = 'snake-save';
  const saveSummary = make('summary', '', 'Save location');
  const saveFields = make('div', 'snake-save-fields');
  const path = doc.createElement('input');
  path.setAttribute('aria-label', 'Snake save path');
  path.value = '/Snake Garden.game.json';
  const folder = makeButton(doc, 'Choose folder', () => void chooseFolder());
  saveFields.append(path, folder);
  saveDetails.append(saveSummary, saveFields);

  const warning = make('div', 'snake-warning');
  warning.setAttribute('role', 'status');
  warning.hidden = true;
  const status = make('div', 'app-status', 'Start a garden when ready.');
  status.setAttribute('role', 'status');
  side.append(dpad, warning, status, guide, help, settings, saveDetails);
  container.append(header, actions, summary, play);

  const savedSettings = readSettings();
  sound.checked = savedSettings.sound;
  volume.value = String(savedSettings.volume);
  motion.checked = savedSettings.motion;
  contrast.checked = savedSettings.contrast;
  audio.setVolume(savedSettings.volume / 100);
  audio.setMuted(!sound.checked);
  volume.disabled = !sound.checked;
  container.classList.toggle('snake-reduced-motion', motion.checked);

  const canvas = doc.createElement('canvas');
  canvas.className = 'snake-canvas';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Snake Garden playfield');
  board.append(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D Canvas unavailable');

  let animFrame = 0;
  let lastTime = performance.now();

  const draw = () => {
    if (disposed || !ctx) return;
    const colors = COLORS[contrast.checked ? 'high' : 'standard'];
    const rect = board.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 4);
    const layout = computeLayout(rect.width || board.clientWidth || 512, rect.height || board.clientHeight || 512, session.gridCols, session.gridRows, dpr);
    const { w: measuredW, h: measuredH, cellSize, boardW, boardH, offsetX, offsetY, targetBufW, targetBufH } = layout;

    if (canvas.width !== targetBufW || canvas.height !== targetBufH) {
      canvas.width = targetBufW;
      canvas.height = targetBufH;
    }
    canvas.style.width = `${measuredW}px`;
    canvas.style.height = `${measuredH}px`;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, measuredW, measuredH);

    ctx.fillStyle = colors.field;
    ctx.fillRect(offsetX, offsetY, boardW, boardH);

    ctx.strokeStyle = colors.grid;
    ctx.lineWidth = 1;
    for (let i = 0; i <= session.gridCols; i++) {
      ctx.beginPath();
      ctx.moveTo(offsetX + i * cellSize, offsetY);
      ctx.lineTo(offsetX + i * cellSize, offsetY + boardH);
      ctx.stroke();
    }
    for (let j = 0; j <= session.gridRows; j++) {
      ctx.beginPath();
      ctx.moveTo(offsetX, offsetY + j * cellSize);
      ctx.lineTo(offsetX + boardW, offsetY + j * cellSize);
      ctx.stroke();
    }

    for (const rock of session.rocks) {
      ctx.fillStyle = colors.rock;
      const rx = offsetX + rock.x * cellSize + 2;
      const ry = offsetY + rock.y * cellSize + 2;
      const rw = cellSize - 4;
      if (ctx.roundRect) {
        ctx.beginPath();
        ctx.roundRect(rx, ry, rw, rw, Math.max(2, cellSize * 0.2));
        ctx.fill();
      } else {
        ctx.fillRect(rx, ry, rw, rw);
      }
      ctx.fillStyle = '#746a70';
      ctx.beginPath();
      ctx.arc(rx + rw * 0.35, ry + rw * 0.35, Math.max(1, rw * 0.1), 0, Math.PI * 2);
      ctx.fill();
    }

    session.snake.forEach((part, index) => {
      ctx.fillStyle = index === 0 ? colors.head : colors.body;
      const sx = offsetX + part.x * cellSize + 2;
      const sy = offsetY + part.y * cellSize + 2;
      const sw = cellSize - 4;
      const r = index === 0 ? Math.max(3, cellSize * 0.3) : Math.max(2, cellSize * 0.2);
      if (ctx.roundRect) {
        ctx.beginPath();
        ctx.roundRect(sx, sy, sw, sw, r);
        ctx.fill();
      } else {
        ctx.fillRect(sx, sy, sw, sw);
      }
      if (index === 0 && sw >= 10) {
        ctx.fillStyle = '#17221b';
        const eyeR = Math.max(1.5, sw * 0.09);
        ctx.beginPath();
        ctx.arc(sx + sw * 0.3, sy + sw * 0.3, eyeR, 0, Math.PI * 2);
        ctx.arc(sx + sw * 0.7, sy + sw * 0.3, eyeR, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    if (session.food) {
      ctx.fillStyle = colors.food;
      const fx = offsetX + session.food.x * cellSize + 2;
      const fy = offsetY + session.food.y * cellSize + 2;
      const fw = cellSize - 4;
      ctx.beginPath();
      ctx.arc(fx + fw / 2, fy + fw / 2, fw * 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7acb5a';
      ctx.beginPath();
      ctx.ellipse(fx + fw * 0.6, fy + fw * 0.25, Math.max(1, fw * 0.2), Math.max(1, fw * 0.1), 0, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  const loop = (currentTime: number) => {
    if (disposed) return;
    const delta = Math.min(currentTime - lastTime, 100);
    lastTime = currentTime;
    const before = {score: session.score, over: session.over, won: session.won};
    session.advance(delta);
    changed(session, before);
    draw();
    if (!disposed) animFrame = requestAnimationFrame(loop);
  };
  animFrame = requestAnimationFrame(loop);

  const resizeObserver = new ResizeObserver(() => {
    if (!disposed) draw();
  });
  resizeObserver.observe(board);

  function announce(message: string): void {
    if (valid()) status.textContent = message;
  }

  function resultMessage(): string | null {
    if (session.won) return 'Garden complete! Choose Start game to play again.';
    if (session.over) return 'Collision. Choose Start game to try again.';
    return null;
  }

  function refresh(): void {
    const target = session.mode === 'campaign' ? gardenConfig(session.gardenId).goal : 0;
    const phase = session.won ? 'Garden complete!' : session.over ? 'Collision — restart to try again.' :
      session.paused ? 'Paused' : 'Playing';
    const value = `${session.mode === 'campaign' ? `Growth ${session.growth}/${target}` : `Score ${session.score}`} · ` +
      `Speed ${['Slow', 'Normal', 'Fast'][session.speed - 1]} · ${phase}`;
    if (value !== lastSummary) {
      lastSummary = value;
      summary.textContent = value;
    }
    pause.textContent = session.paused ? 'Resume' : 'Pause';
    pause.setAttribute('aria-label', pause.textContent);
    pause.disabled = resultMessage() !== null;
    goal.textContent = session.mode === 'campaign'
      ? `${session.growth} of ${target} seedlings`
      : `Endless · ${session.score} points`;
    garden.disabled = session.mode === 'classic';
    lastScore = session.score;
  }

  function turn(direction: DirectionName): void {
    if (!valid() || busy || session.paused || session.over) return;
    if (session.queueTurn(direction)) { mark(); audio.eat(); }
  }

  function togglePause(): void {
    if (busy || !valid() || resultMessage()) return;
    if (session.paused) {
      if (sound.checked) audio.unlock();
      session.resume();
      mark();
      announce('Playing. Garden guide is watching your route.');
    } else {
      session.pause();
      announce('Game paused. Press Resume to continue.');
    }
    refresh();
  }

  async function startGame(): Promise<void> {
    if (!valid() || busy) return;
    busy = true; session.pause(); refresh();
    try {
    if (dirty && !await host.ui.confirm?.('Start a new game and discard unsaved progress?', {
      title: 'Unsaved garden progress', confirmLabel: 'Start new game', cancelLabel: 'Keep game',
      danger: true, signal,
    })) {
      announce(resultMessage() ?? 'Game paused. Press Resume to continue.');
      return;
    }
    if (!valid()) return;
    session = new SnakeSession(seed(), mode.value as Mode, Number(garden.value));
    session.speed = Number(speed.value) as Speed;
    session.resume();
    savedPath = null;
    savedVersion = null;
    watchSerial += 1;
    unwatch();
    setDirty(true);
    revision += 1;
    warning.hidden = true;
    if (host.w) {
      delete host.w.launchContext;
      host.w.title = 'Snake Garden';
    }
    if (sound.checked) audio.unlock();
    lastSummary = '';
    refresh();
    announce(session.mode === 'campaign'
      ? `Garden ${session.gardenId + 1} started. Reach ${gardenConfig(session.gardenId).goal} seedlings.`
      : 'Classic endless garden started. Press Pause when needed.');
    board.focus({preventScroll: true});
    } finally { busy = false; }
  }

  function changed(current: SnakeSession, before: {score: number; over: boolean; won: boolean}): void {
    if (current.score > before.score) {
      mark();
      if (sound.checked) audio.eat();
    }
    if (current.over && !before.over) {
      mark();
      if (sound.checked) (current.won ? audio.win() : audio.fail());
      current.pause();
      const result = resultMessage();
      if (result) announce(result);
    }
    refresh();
  }

  function watch(context: FileContext, pathValue: string, version: string): void {
    unwatch();
    const serial = ++watchSerial;
    const check = async () => {
      if (!valid() || !context.valid() || savedPath !== pathValue || savedVersion !== version) return;
      try {
        const current = context.files.stat ? await context.files.stat(pathValue) : await context.files.read(pathValue);
        if (serial === watchSerial && (current.status === 'conflict' || current.version !== version)) {
          warning.textContent = current.status === 'conflict'
            ? 'This save has conflicting copies. Your garden is unchanged; resolve them in Files.'
            : 'The saved garden changed. Your current game is unchanged; save a copy or reopen it.';
          warning.hidden = false;
        }
      } catch {
        if (serial === watchSerial) {
          warning.textContent = 'The saved garden is unavailable. Your current game is unchanged.';
          warning.hidden = false;
        }
      }
    };
    unwatch = context.files.subscribe?.(check) || (() => {});
    queueMicrotask(check);
  }

  async function save(): Promise<void> {
    if (!valid() || busy) return;
    busy = true;
    const capturedRevision = revision;
    const requested = path.value;
    session.pause();
    refresh();
    state.dirty = true;
    const snapshot = encodeSave(session);
    try {
      const context = await gameFiles.fileContext();
      const target = context.path(requested);
      if (!target.toLowerCase().endsWith('.game.json')) throw new Error('Use a .game.json file name.');
      let expected: string | null = null;
      try {
        const existing = context.files.stat ? await context.files.stat(target) : await context.files.read(target);
        if (existing.status === 'conflict') throw new Error('Resolve the conflict in Files first.');
        if (target === savedPath && savedVersion) {
          if (existing.version !== savedVersion) throw new Error('The saved garden changed. Save a copy or reopen it.');
        } else {
          const replace = await host.ui.confirm?.('Replace ' + target + '?', {
            title: 'Replace saved garden', confirmLabel: 'Replace', cancelLabel: 'Cancel', danger: true, signal,
          });
          if (!replace) {
            announce('Save cancelled. ' + (resultMessage() ?? 'Game remains paused.'));
            return;
          }
        }
        expected = existing.version;
      } catch (error) {
        if (!(error instanceof Error) || error.message !== 'File not found.') throw error;
        if (target === savedPath && savedVersion) throw new Error('The saved garden was removed. Save a copy or reopen it.');
      }
      if (!valid() || !context.valid()) return;
      const result = await context.files.write(target, snapshot, expected);
      if (!valid() || !context.valid()) return;
      savedPath = target;
      savedVersion = result.version;
      path.value = target;
      if (host.w) {
        host.w.launchContext = Object.freeze({version: 1, storage: 'mirror', path: target, owner});
        host.w.title = target.split('/').pop() + ' — Snake Garden';
      }
      setDirty(revision !== capturedRevision);
      watch(context, target, result.version);
      announce(result.status === 'conflict'
        ? 'Saved on this device with conflicting copies. Resolve them in Files.'
        : gameFiles.temporary ? 'Saved in this tab. Download the file from Files to keep a copy.' : 'Saved to My files; syncing with the server.');
    } catch (error) {
      announce('Could not save: ' + (error instanceof Error ? error.message : 'unknown error'));
    } finally {
      state.dirty = dirty;
      busy = false;
    }
  }

  async function open(selected?: string, initialLoad = false): Promise<void> {
    if (!valid() || busy) return;
    busy = true;
    let opened = false;
    session.pause();
    refresh();
    try {
      if (dirty && !await host.ui.confirm?.('Open a saved garden and discard current progress?', {
        title: 'Unsaved garden progress', confirmLabel: 'Discard progress', cancelLabel: 'Keep garden',
        danger: true, signal,
      })) {
        announce(resultMessage() ?? 'Game paused. Press Resume to continue.');
        return;
      }
      const choice = selected || await host.storage.pickFile?.({extensions: ['.json'], signal});
      if (!choice || !valid()) return;
      const context = await gameFiles.fileContext();
      const target = context.path(choice);
      const file = await context.files.read(target);
      if (file.status === 'conflict') throw new Error('Resolve the conflict in Files first.');
      if (file.data.byteLength > 8 * 1024 * 1024) throw new Error('Save file is too large.');
      const restored = sessionFromSave(decodeSave(new TextDecoder('utf-8', {fatal: true}).decode(file.data)));
      if (!valid() || !context.valid()) return;
      session.applySnapshot(restored.snapshot());
      session.pause();
      mode.value = session.mode;
      garden.value = String(session.gardenId);
      speed.value = String(session.speed);
      savedPath = target;
      savedVersion = file.version;
      path.value = target;
      setDirty(false);
      warning.hidden = true;
      if (host.w) {
        host.w.launchContext = Object.freeze({version: 1, storage: 'mirror', path: target, owner});
        host.w.title = target.split('/').pop() + ' — Snake Garden';
      }
      watch(context, target, file.version);
      lastSummary = '';
      refresh();
      const result = resultMessage();
      announce(result ? 'Garden loaded. ' + result : 'Garden loaded and paused. Press Resume to play.');
      opened = true;
    } catch (error) {
      announce('Could not open garden: ' + (error instanceof Error ? error.message : 'unknown error'));
    } finally {
      if (initialLoad && !opened && valid() && host.w && host.w.launchContext?.path === selected) {
        delete host.w.launchContext;
        host.w.title = 'Snake Garden';
        path.value = '/Snake Garden.game.json';
      }
      busy = false;
    }
  }

  async function chooseFolder(): Promise<void> {
    try {
      const folderPath = await host.storage.pickFolder?.({signal});
      if (folderPath === null || folderPath === undefined || !valid()) return;
      const context = await gameFiles.fileContext();
      if (!valid() || !context.valid()) return;
      path.value = context.path((folderPath === '/' ? '' : folderPath) + '/' +
        context.name(path.value.split('/').pop() || 'Snake Garden.game.json'));
    } catch (error) {
      announce('Could not choose folder: ' + (error instanceof Error ? error.message : 'unknown error'));
    }
  }

  const keyboard = (event: KeyboardEvent): void => {
    const directions: Record<string, DirectionName> = {
      ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
      w: 'up', s: 'down', a: 'left', d: 'right',
    };
    const direction = directions[event.key.length === 1 ? event.key.toLowerCase() : event.key];
    if (direction) {
      event.preventDefault();
      turn(direction);
    } else if (event.key === 'p' || event.key === 'P' || event.key === 'Escape') {
      event.preventDefault();
      if (!event.repeat) togglePause();
    }
  };
  const pointerDown = (event: PointerEvent): void => {
    if (event.button !== 0) return;
    swipe = {id: event.pointerId, x: event.clientX, y: event.clientY};
    board.setPointerCapture(event.pointerId);
  };
  const pointerUp = (event: PointerEvent): void => {
    if (!swipe || swipe.id !== event.pointerId) return;
    const dx = event.clientX - swipe.x;
    const dy = event.clientY - swipe.y;
    swipe = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return;
    turn(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down'));
  };
  const pointerCancel = (): void => {
    swipe = null;
  };
  const suspend = (): void => {
    if (!valid() || busy || session.paused || resultMessage()) return;
    session.pause();
    refresh();
    announce('Game paused. Press Resume when ready.');
  };
  const visibility = (): void => {
    if (doc.hidden) suspend();
  };
  const saveSettings = (): void => {
    audio.setMuted(!sound.checked);
    audio.setVolume(Number(volume.value) / 100);
    volume.disabled = !sound.checked;
    try {
      if (!gameFiles.temporary) localStorage.setItem('snake-garden-settings:' + owner, JSON.stringify({
        sound: sound.checked, volume: Number(volume.value), motion: motion.checked, contrast: contrast.checked,
      }));
    } catch {}
  };

  sound.addEventListener('change', () => {
    if (sound.checked) audio.unlock();
    saveSettings();
  });
  volume.addEventListener('input', saveSettings);
  motion.addEventListener('change', () => {
    container.classList.toggle('snake-reduced-motion', motion.checked);
    saveSettings();
  });
  contrast.addEventListener('change', saveSettings);
  mode.addEventListener('change', () => {
    garden.disabled = mode.value === 'classic';
  });
  board.addEventListener('keydown', keyboard);
  board.addEventListener('pointerdown', pointerDown);
  board.addEventListener('pointerup', pointerUp);
  board.addEventListener('pointercancel', pointerCancel);
  const desktopWindow = container.closest('.window');
  const windowObserver = desktopWindow ? new MutationObserver(() => {
    if (desktopWindow.hasAttribute('hidden') || !desktopWindow.classList.contains('focused') || desktopWindow.classList.contains('rolled')) suspend();
  }) : null;
  windowObserver?.observe(desktopWindow!, {attributes: true, attributeFilter: ['class', 'hidden']});
  window.addEventListener('blur', suspend);
  doc.addEventListener('visibilitychange', visibility);
  refresh();

  if (host.w?.launchContext?.storage === 'mirror' && host.w.launchContext.owner === owner) {
    path.value = host.w.launchContext.path;
    const initialPath = host.w.launchContext.path;
    queueMicrotask(() => void open(initialPath, true));
  }

  return {
    dispose(): void {
      if (disposed) return;
      disposed = true;
      watchSerial += 1;
      unwatch();
      resizeObserver.disconnect();
      board.removeEventListener('keydown', keyboard);
      board.removeEventListener('pointerdown', pointerDown);
      board.removeEventListener('pointerup', pointerUp);
      board.removeEventListener('pointercancel', pointerCancel);
      windowObserver?.disconnect();
      window.removeEventListener('blur', suspend);
      doc.removeEventListener('visibilitychange', visibility);
      audio.dispose();
      cancelAnimationFrame(animFrame);
      animFrame = 0;
      container.replaceChildren();
    },
  };

  function readSettings(): {sound: boolean; volume: number; motion: boolean; contrast: boolean} {
    try {
      const value = gameFiles.temporary ? null : JSON.parse(localStorage.getItem('snake-garden-settings:' + owner) || 'null');
      if (value && typeof value.sound === 'boolean' && Number.isFinite(value.volume)) {
        return {
          sound: value.sound,
          volume: Math.max(0, Math.min(100, value.volume)),
          motion: value.motion === true,
          contrast: value.contrast === true,
        };
      }
    } catch {}
    return {sound: false, volume: 35, motion: false, contrast: false};
  }
}
