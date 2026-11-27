/**
 * Composition root for «Нитка».
 *
 * Session: pay once (10 pushkins), three figures, two minutes on the clock.
 * The player drags a thread through every button of a figure, each exactly
 * once; a figure sewn in time counts, and the reward depends on how many were
 * sewn. The loop only drives the timer and the effects — the puzzle itself is
 * a pure module (thread-rules.js) that can be tested headless.
 */
import { sessionLevels } from './thread-levels.js';
import { createPuzzle } from './thread-rules.js';
import { ThreadRenderer } from './thread-renderer.js';
import { ThreadStore } from './thread-store.js';
import { computeLayout } from './thread-layout.js';
import { ENTRY_COST, DEMO_TOPUP, FIGURES, SESSION_SECONDS as SESSION_LENGTH, rewardForFigures, canStart } from './thread-economy.js';
import { AudioEngine } from './audio.js';

const QA = new URLSearchParams(window.location.search).has('qa');
const $ = (id) => document.getElementById(id);

const el = {
  canvas: $('thCanvas'),
  stage: $('thStage'),
  screens: {
    menu: $('screenMenu'),
    game: $('screenGame'),
    result: $('screenResult'),
  },
  wallet: [...document.querySelectorAll('[data-wallet]')],
  menuBest: $('menuBest'),
  menuStats: $('menuStats'),
  play: $('btnPlay'),
  playSub: $('playSub'),
  howto: $('btnHowto'),
  topUp: $('btnTopUp'),
  topUpResult: $('btnTopUpResult'),
  soundMenu: $('btnSoundMenu'),
  soundGame: $('btnSoundGame'),
  pause: $('btnPause'),
  figureChip: $('figureChip'),
  figureDots: [...document.querySelectorAll('[data-figure-dot]')],
  timerText: $('timerText'),
  timerBar: $('timerBar'),
  hintButton: $('btnHint'),
  hintText: $('hintText'),
  figurePreview: $('figurePreview'),
  figureName: $('figureName'),
  figureSub: $('figureSub'),
  banner: $('thBanner'),
  bannerTitle: $('bannerTitle'),
  bannerSub: $('bannerSub'),
  resultTitle: $('resultTitle'),
  resultSub: $('resultSub'),
  resultReward: $('resultReward'),
  resultFigures: $('resultFigures'),
  resultTime: $('resultTime'),
  resultBest: $('resultBest'),
  resultBalance: $('resultBalance'),
  resultBalanceBefore: $('resultBalanceBefore'),
  replay: $('btnReplay'),
  replaySub: $('replaySub'),
  backToMenu: $('btnMenu'),
  resultDemoNote: $('resultDemoNote'),
  howtoModal: $('howtoModal'),
  howtoClose: $('btnHowtoClose'),
  howtoDone: $('btnHowtoDone'),
  howtoStart: $('btnHowtoStart'),
  pauseModal: $('pauseModal'),
  resume: $('btnResume'),
  pauseExit: $('btnPauseExit'),
  pauseFigures: $('pauseFigures'),
  pauseTime: $('pauseTime'),
  exitModal: $('exitModal'),
  exitConfirm: $('btnExitConfirm'),
  exitStay: $('btnExitStay'),
  toast: $('toast'),
  confetti: $('confetti'),
};

const store = new ThreadStore();
const audio = new AudioEngine({ sound: store.settings.sound, music: false });
const renderer = new ThreadRenderer(el.canvas);

const state = {
  screen: 'menu',
  paused: false,
  running: false,
  phase: 'idle',
  figureIndex: 0,
  solvedFigures: 0,
  levels: [],
  timeLeft: SESSION_LENGTH,
  puzzle: null,
  level: null,
  live: null,
  hover: null,
  hint: null,
  hintUntil: 0,
  pathChangedAt: 0,
  settled: false,
  lastTime: 0,
  bannerTimer: null,
  figureStartedAt: 0,
  figureTimes: [],
  howtoStartAfter: false,
};

/* ------------------------------------------------------------------ helpers */

function setWallets() {
  for (const node of el.wallet) node.textContent = String(store.balance);
}

function renderSound() {
  const on = store.settings.sound;
  for (const button of [el.soundMenu, el.soundGame]) {
    if (!button) continue;
    button.setAttribute('aria-pressed', String(on));
    button.setAttribute('aria-label', on ? 'Выключить звук' : 'Включить звук');
    button.classList.toggle('is-off', !on);
  }
}

function formatTime(seconds) {
  const value = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}`;
}

function renderMenu() {
  setWallets();
  renderSound();
  const best = store.stats.bestFigures;
  if (el.menuBest) el.menuBest.textContent = `${best}/${FIGURES}`;
  if (el.menuStats) {
    const runs = store.stats.runs;
    el.menuStats.hidden = runs === 0;
    el.menuStats.textContent = runs
      ? `Партий: ${runs} · лучший результат: ${best}/${FIGURES} · лучшие фигуры сшиты`
      : '';
  }
  const enough = canStart(store.balance);
  el.play.classList.toggle('is-disabled', !enough);
  el.play.setAttribute('aria-disabled', String(!enough));
  el.playSub.textContent = enough ? `10 пуговок · ${FIGURES} фигуры · 2,5 минуты` : 'Не хватает пуговок — возьмите демо';
}

function showScreen(name) {
  state.screen = name;
  for (const [key, node] of Object.entries(el.screens)) {
    node.classList.toggle('is-active', key === name);
  }
  if (name === 'menu') renderMenu();
  if (name === 'game') requestAnimationFrame(resizeStage);
}

function toast(text, tone = '') {
  el.toast.textContent = text;
  el.toast.className = `th-toast is-visible${tone ? ` th-toast--${tone}` : ''}`;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => {
    el.toast.className = 'th-toast';
  }, 2400);
}

function confetti(count = 40) {
  if (!el.confetti) return;
  const colors = ['#E8623E', '#6260C6', '#FED78C', '#7FC8A9', '#D2D0FF'];
  for (let i = 0; i < count; i += 1) {
    const piece = document.createElement('i');
    piece.style.left = `${24 + Math.random() * 52}%`;
    piece.style.background = colors[i % colors.length];
    piece.style.setProperty('--dx', `${(Math.random() - 0.5) * 240}px`);
    piece.style.setProperty('--delay', `${Math.random() * 0.3}s`);
    piece.style.setProperty('--spin', `${Math.random() * 720 - 360}deg`);
    el.confetti.appendChild(piece);
    setTimeout(() => piece.remove(), 2200);
  }
}

/* ------------------------------------------------------------------ layout */

function stageSize() {
  const rect = el.stage.getBoundingClientRect();
  return {
    width: rect.width > 60 ? rect.width : Math.max(280, window.innerWidth - 24),
    height: rect.height > 60 ? rect.height : Math.max(320, window.innerHeight * 0.6),
  };
}

function resizeStage() {
  const { width, height } = stageSize();
  renderer.resize(width, height, window.devicePixelRatio || 1);
  drawFrame();
}

function queueResize() {
  requestAnimationFrame(resizeStage);
}

/* ----------------------------------------------------------------- session */

function requestPlay() {
  if (!canStart(store.balance)) {
    toast('Не хватает пуговок. Возьмите демо +50.', 'warn');
    return;
  }
  if (!store.settings.tutorialSeen) {
    openHowto(true);
    return;
  }
  startRun();
}

function startRun() {
  const run = store.beginRun();
  if (!run) {
    toast('Попытка недоступна: не хватает пуговок или партия уже идёт.', 'warn');
    renderMenu();
    return;
  }
  clearTimeout(state.bannerTimer);
  state.figureIndex = 0;
  state.solvedFigures = 0;
  state.levels = sessionLevels(store.stats.runs);
  state.timeLeft = SESSION_LENGTH;
  state.figureTimes = [];
  state.settled = false;
  state.paused = false;
  state.hover = null;
  state.live = null;
  state.hint = null;
  setWallets();
  showScreen('game');
  resizeStage();
  audio.unlock().catch(() => {});
  loadFigure(0, { intro: true });
}

function loadFigure(index, { intro = false } = {}) {
  const level = state.levels[index] ?? state.levels[0];
  state.figureIndex = index;
  state.level = level;
  state.puzzle = createPuzzle(level);
  state.live = null;
  state.hover = null;
  state.hint = null;
  state.pathChangedAt = 0;
  state.figureStartedAt = performance.now();
  renderer.setLevel(level, performance.now());
  renderPreview(level);
  updateHud();
  if (intro) {
    showBanner(level.name, `Фигура ${index + 1} из ${FIGURES} · ${level.shape}`, 1500);
  } else {
    showBanner(level.name, level.intro, 1200);
  }
}

function showBanner(title, sub, ms, { resume = true } = {}) {
  state.phase = 'banner';
  state.running = false;
  el.bannerTitle.textContent = title;
  el.bannerSub.textContent = sub;
  el.banner.hidden = false;
  el.banner.classList.add('is-visible');
  clearTimeout(state.bannerTimer);
  state.bannerTimer = setTimeout(() => {
    el.banner.classList.remove('is-visible');
    setTimeout(() => {
      el.banner.hidden = true;
    }, 260);
    if (resume && state.screen === 'game' && !state.paused) {
      state.phase = 'play';
      state.running = true;
    }
  }, ms);
}

/**
 * Draw the target figure as a small stitched stencil above the field. It shows
 * the shape the level is meant to become, but not where the thread starts or
 * which way it goes — enough to read a spiral, not enough to skip the puzzle.
 */
function renderPreview(level) {
  if (!el.figurePreview) return;
  const size = 100;
  const pad = 13;
  const xs = level.points.map((point) => point[0]);
  const ys = level.points.map((point) => point[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const span = Math.max(maxX - minX, maxY - minY) || 1;
  const scale = (size - pad * 2) / span;
  const offsetX = pad + ((span - (maxX - minX)) / 2) * scale;
  const offsetY = pad + ((span - (maxY - minY)) / 2) * scale;
  const toScreen = ([x, y]) => [offsetX + (x - minX) * scale, offsetY + (y - minY) * scale];
  const line = level.solution
    .map((index) => toScreen(level.points[index]))
    .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
    .join(' ');
  const dots = level.points
    .map((point) => toScreen(point))
    .map(([x, y]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.2" />`)
    .join('');
  el.figurePreview.innerHTML =
    `<polyline points="${line}" fill="none" stroke="${level.thread}" stroke-width="2.6" ` +
    'stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="3.4 2.8" opacity="0.8" />' +
    `<g fill="${level.thread}" opacity="0.92">${dots}</g>`;
  if (el.figureName) el.figureName.textContent = level.name;
  if (el.figureSub) el.figureSub.textContent = `${level.points.length} пуговиц · ${level.shape}`;
}

function updateHud() {
  const puzzle = state.puzzle;
  if (!puzzle) return;
  el.figureChip.textContent = `${state.figureIndex + 1}/${FIGURES}`;  for (let i = 0; i < el.figureDots.length; i += 1) {
    el.figureDots[i].classList.toggle('is-done', i < state.solvedFigures);
    el.figureDots[i].classList.toggle('is-current', i === state.figureIndex);
  }
  el.timerText.textContent = formatTime(state.timeLeft);
  const ratio = Math.max(0, Math.min(1, state.timeLeft / SESSION_LENGTH));
  el.timerBar.style.width = `${ratio * 100}%`;
  el.timerBar.classList.toggle('is-low', state.timeLeft <= 20);
  el.hintText.textContent = puzzle.deadEnd
    ? 'Тупик: вернись по нитке назад'
    : `Сшито ${puzzle.path.length} из ${puzzle.count}`;
  el.hintText.classList.toggle('is-warn', puzzle.deadEnd);
}

function finishRun(reason) {
  if (state.settled || !state.puzzle) return;
  state.settled = true;
  state.running = false;
  const spent = Math.round(SESSION_LENGTH - state.timeLeft);
  const result = store.settleRun(state.solvedFigures, spent);
  if (!result) return;
  renderResult(result, reason);
}

function renderResult(result, reason = 'time') {
  const figures = result.figures;
  const titles = ['Пустая катушка', 'Первый стежок', 'Половина картины', 'Почти вышивка', 'Вся картина!'];
  const subs = [
    'Ни одной фигуры за отведённое время — попробуй ещё, первый стежок простой.',
    'Одна фигура сшита. Ещё немного — и награда вырастет.',
    'Две фигуры сшиты. Ещё две — и полная вышивка.',
    'Три фигуры из четырёх. Осталась одна.',
    'Все четыре фигуры сшиты. Отличная работа.',
  ];
  el.resultTitle.textContent = reason === 'time' && figures < FIGURES ? 'Время вышло' : titles[figures];
  el.resultSub.textContent = reason === 'time' && figures < FIGURES
    ? `Песочные часы остановились. ${subs[figures]}`
    : subs[figures];
  el.resultReward.textContent = String(result.reward);
  el.resultFigures.textContent = `${figures}/${FIGURES}`;
  el.resultTime.textContent = formatTime(result.seconds);
  el.resultBest.textContent = `${Math.max(store.stats.bestFigures, figures)}/${FIGURES}`;
  el.resultBalance.textContent = String(result.balance);
  el.resultBalanceBefore.textContent = `было ${result.balanceBefore}`;

  const enough = canStart(store.balance);
  el.replay.classList.toggle('is-disabled', !enough);
  el.replay.setAttribute('aria-disabled', String(!enough));
  el.replaySub.textContent = enough ? `10 пуговок · ещё ${FIGURES} фигуры` : 'Не хватает пуговок';
  el.resultDemoNote.hidden = enough;
  showScreen('result');
  setWallets();
  if (figures === FIGURES) confetti(46);
  audio.play(figures === FIGURES ? 'win' : 'click');
}

/* -------------------------------------------------------------------- input */

function canvasPoint(event) {
  const rect = el.canvas.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

function hitAt(point) {
  return renderer.layout.nearestPoint(point.x, point.y, state.puzzle.points);
}

function canInteract() {
  return Boolean(
    state.screen === 'game' &&
      state.puzzle &&
      !state.puzzle.solved &&
      state.running &&
      !state.paused &&
      !document.querySelector('.th-modal:not([hidden])'),
  );
}

function applyHover(point) {
  state.live = point;
  const index = hitAt(point);
  if (index === null) {
    state.hover = null;
    return null;
  }
  const puzzle = state.puzzle;
  const inPath = puzzle.path.includes(index);
  const validNext = !inPath && puzzle.availableMoves().includes(index);
  state.hover = inPath || validNext ? index : null;
  return state.hover;
}

function onPointerDown(event) {
  if (!canInteract()) return;
  event.preventDefault();
  el.canvas.setPointerCapture?.(event.pointerId);
  const point = canvasPoint(event);
  applyHover(point);
  const index = hitAt(point);
  if (index === null) return;
  const puzzle = state.puzzle;
  if (puzzle.path.length === 0) {
    if (puzzle.start(index)) {
      state.pathChangedAt = performance.now();
      audio.play('place');
      renderer.addSpark(...pointAsArray(index), state.level.thread, 4, 70);
      updateHud();
    }
    return;
  }
  const inPath = puzzle.path.includes(index);
  if (inPath) {
    if (puzzle.undoTo(index)) {
      state.pathChangedAt = performance.now();
      audio.play('click');
      updateHud();
    }
    return;
  }
  if (puzzle.extend(index)) {
    state.pathChangedAt = performance.now();
    audio.play('place');
    renderer.addSpark(...pointAsArray(index), state.level.thread, 4, 70);
    if (puzzle.solved) onSolved();
    updateHud();
  }
}

function pointAsArray(index) {
  const screen = renderer.layout.toScreen(state.puzzle.points[index]);
  return [screen.x, screen.y];
}

function onPointerMove(event) {
  if (!canInteract()) return;
  const point = canvasPoint(event);
  const hover = applyHover(point);
  if (hover !== null) {
    const puzzle = state.puzzle;
    if (!puzzle.path.includes(hover) && puzzle.availableMoves().includes(hover)) {
      // Extend as soon as the finger reaches a valid new button — this is how
      // a thread is pulled through, and it keeps the drag one continuous move.
      if (puzzle.extend(hover)) {
        state.pathChangedAt = performance.now();
        audio.play('place');
        renderer.addSpark(...pointAsArray(hover), state.level.thread, 4, 70);
        if (puzzle.solved) onSolved();
        updateHud();
      }
    }
  }
}

function onPointerUp() {
  state.live = null;
  state.hover = null;
}

function onSolved() {
  const puzzle = state.puzzle;
  if (!puzzle || !puzzle.solved) return;
  state.running = false;
  state.solvedFigures += 1;
  const seconds = Math.round((performance.now() - state.figureStartedAt) / 1000);
  state.figureTimes.push(seconds);
  renderer.markSolved(performance.now());
  const center = puzzle.points.reduce((acc, p) => {
    const screen = renderer.layout.toScreen(p);
    return [acc[0] + screen.x / puzzle.count, acc[1] + screen.y / puzzle.count];
  }, [0, 0]);
  renderer.addRing(center[0], center[1], state.level.thread, renderer.layout.radius * 0.4, renderer.layout.size * 0.5, 0.6);
  for (const index of puzzle.path) {
    renderer.addSpark(...pointAsArray(index), state.level.palette[index % state.level.palette.length], 8, 130);
  }
  audio.play('pop', { combo: 4 });
  updateHud();
  showBanner('Сшито!', `${state.level.name} · ${seconds} с`, 900, { resume: false });
  clearTimeout(state.bannerTimer);
  state.bannerTimer = setTimeout(() => {
    if (state.figureIndex + 1 < state.levels.length) {
      loadFigure(state.figureIndex + 1, { intro: true });
    } else {
      finishRun('complete');
    }
  }, 1300);
}

function useHint() {
  if (!canInteract()) return;
  const puzzle = state.puzzle;
  if (puzzle.deadEnd) {
    toast('Тупик: веди нитку назад к предыдущей пуговице', 'warn');
    audio.play('click');
    return;
  }
  const next = puzzle.hint();
  if (next === null) {
    toast('Подсказки закончились — попробуй сбросить фигуру', 'warn');
    return;
  }
  state.hint = next;
  state.hintUntil = performance.now() + 2600;
  audio.play('click');
  const screen = renderer.layout.toScreen(puzzle.points[next]);
  renderer.addRing(screen.x, screen.y, state.level.thread, 8, renderer.layout.radius * 2.1, 0.6);
}

function onKeyDown(event) {
  if (state.screen !== 'game') return;
  if (event.key === 'Escape') {
    event.preventDefault();
    if (state.paused && !el.pauseModal.hidden) resumeGame();
    else pauseGame();
    return;
  }
  if (event.key === 'h' || event.key === 'р') {
    event.preventDefault();
    useHint();
    return;
  }
  if (event.key === 'r' || event.key === 'к') {
    event.preventDefault();
    if (canInteract()) {
      state.puzzle.reset();
      state.hint = null;
      updateHud();
      toast('Фигура сброшена');
    }
  }
}

/* ------------------------------------------------------------------- modals */

function openModal(node) {
  node.hidden = false;
  const focusable = node.querySelector('button:not([hidden]):not(:disabled)');
  if (focusable) requestAnimationFrame(() => focusable.focus({ preventScroll: true }));
}

function closeModal(node) {
  node.hidden = true;
}

function openHowto(startAfter) {
  state.howtoStartAfter = startAfter;
  closeModal(el.pauseModal);
  closeModal(el.exitModal);
  openModal(el.howtoModal);
  el.howtoStart.hidden = !startAfter;
}

function closeHowto({ start = false } = {}) {
  closeModal(el.howtoModal);
  store.markTutorialSeen();
  const shouldStart = start && state.howtoStartAfter;
  state.howtoStartAfter = false;
  if (shouldStart) startRun();
}

function pauseGame() {
  if (state.screen !== 'game' || !state.puzzle) return;
  state.paused = true;
  state.running = false;
  el.pauseFigures.textContent = `${state.solvedFigures}/${FIGURES}`;
  el.pauseTime.textContent = formatTime(state.timeLeft);
  openModal(el.pauseModal);
}

function resumeGame() {
  state.paused = false;
  closeModal(el.pauseModal);
  if (!state.puzzle?.solved) {
    state.running = true;
    state.phase = 'play';
  }
}

function askExit() {
  closeModal(el.pauseModal);
  openModal(el.exitModal);
}

function confirmExit() {
  closeModal(el.exitModal);
  store.abandonRun();
  state.puzzle = null;
  state.running = false;
  state.paused = false;
  showScreen('menu');
  setWallets();
}

function topUpDemo() {
  store.topUpDemo(DEMO_TOPUP);
  setWallets();
  renderMenu();
  if (state.screen === 'result') {
    const enough = canStart(store.balance);
    el.replay.classList.toggle('is-disabled', !enough);
    el.resultDemoNote.hidden = enough;
    el.resultBalance.textContent = String(store.balance);
  }
  toast('Демо-пополнение: +50 пуговок', 'ok');
}

function toggleSound() {
  const next = store.setSound(!store.settings.sound);
  audio.setSettings({ sound: next });
  renderSound();
  if (next) audio.unlock().catch(() => {});
}

/* --------------------------------------------------------------------- loop */

function drawFrame() {
  if (!state.puzzle) return;
  if (state.hint !== null && performance.now() > state.hintUntil) state.hint = null;
  renderer.draw({
    now: performance.now(),
    puzzle: state.puzzle,
    live: state.live,
    hover: state.hover,
    hint: state.hint,
    deadEnd: state.puzzle.deadEnd,
    pathChangedAt: state.pathChangedAt,
  });
}

function frame(timestamp) {
  requestAnimationFrame(frame);
  const last = state.lastTime || timestamp;
  const dt = Math.min(0.05, Math.max(0, (timestamp - last) / 1000));
  state.lastTime = timestamp;

  if (state.screen === 'game' && state.puzzle) {
    if (state.running && !state.paused) {
      state.timeLeft = Math.max(0, state.timeLeft - dt);
      el.timerText.textContent = formatTime(state.timeLeft);
      el.timerBar.style.width = `${Math.max(0, Math.min(1, state.timeLeft / SESSION_LENGTH)) * 100}%`;
      el.timerBar.classList.toggle('is-low', state.timeLeft <= 20);
      if (state.timeLeft <= 0) {
        state.running = false;
        showBanner('Время вышло', `${state.solvedFigures} из ${FIGURES} фигур`, 900, { resume: false });
        audio.play('lose');
        clearTimeout(state.bannerTimer);
        state.bannerTimer = setTimeout(() => finishRun('time'), 1000);
      }
    }
    renderer.update(dt);
    drawFrame();
  }
}

requestAnimationFrame(frame);

/* ----------------------------------------------------------------- bindings */

el.play.addEventListener('click', requestPlay);
el.howto.addEventListener('click', () => openHowto(false));
el.topUp.addEventListener('click', topUpDemo);
el.topUpResult?.addEventListener('click', topUpDemo);
el.soundMenu.addEventListener('click', toggleSound);
el.soundGame?.addEventListener('click', toggleSound);
el.pause.addEventListener('click', pauseGame);
el.resume.addEventListener('click', resumeGame);
el.pauseExit.addEventListener('click', askExit);
el.exitStay.addEventListener('click', () => closeModal(el.exitModal));
el.exitConfirm.addEventListener('click', confirmExit);
el.howtoClose.addEventListener('click', () => closeHowto());
el.howtoDone.addEventListener('click', () => closeHowto());
el.howtoStart.addEventListener('click', () => closeHowto({ start: true }));
el.hintButton.addEventListener('click', useHint);
el.replay.addEventListener('click', () => {
  if (!canStart(store.balance)) {
    toast('Не хватает пуговок. Возьмите демо +50.', 'warn');
    return;
  }
  startRun();
});
el.backToMenu.addEventListener('click', () => {
  state.puzzle = null;
  state.running = false;
  showScreen('menu');
});

el.canvas.addEventListener('pointerdown', onPointerDown);
el.canvas.addEventListener('pointermove', onPointerMove);
el.canvas.addEventListener('pointerup', onPointerUp);
el.canvas.addEventListener('pointercancel', onPointerUp);
el.canvas.addEventListener('pointerleave', onPointerUp);
el.canvas.addEventListener('contextmenu', (event) => event.preventDefault());
window.addEventListener('keydown', onKeyDown);
window.addEventListener('resize', queueResize);
window.addEventListener('orientationchange', () => setTimeout(queueResize, 140));
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.screen === 'game' && state.puzzle && !state.puzzle.solved) pauseGame();
});
if ('ResizeObserver' in window) {
  const observer = new ResizeObserver(() => queueResize());
  observer.observe(el.stage);
}

/* --------------------------------------------------------------------- boot */

if (store.hasActiveRun) store.settleRun(0, 0);
renderMenu();
renderSound();
setWallets();

if (QA) {
  window.__thread = {
    state,
    store,
    renderer,
    get puzzle() {
      return state.puzzle;
    },
    get level() {
      return state.level;
    },
    startRun,
    requestPlay,
    pointToScreen(index) {
      return renderer.layout.toScreen(state.puzzle.points[index]);
    },
    hitAtScreen(x, y) {
      return renderer.layout.nearestPoint(x, y, state.puzzle.points);
    },
    /** Solve the current figure through its authored solution (QA only). */
    solveCurrent() {
      const puzzle = state.puzzle;
      const level = state.level;
      puzzle.reset();
      puzzle.start(level.solution[0]);
      for (let i = 1; i < level.solution.length; i += 1) puzzle.extend(level.solution[i]);
      if (puzzle.solved) onSolved();
      updateHud();
      return puzzle.solved;
    },
    setTime(seconds) {
      state.timeLeft = Math.max(0, Number(seconds) || 0);
      el.timerText.textContent = formatTime(state.timeLeft);
    },
    finishRun,
    constants: { ENTRY_COST, SESSION_SECONDS: SESSION_LENGTH, FIGURES },
  };
}
