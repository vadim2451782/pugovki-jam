/**
 * Contest controller for «Лопай пуговки».
 *
 * This entry is deliberately separate from `js/main.js`: it composes the same
 * pure engine modules (layout, grid, physics, Game, AudioEngine) with a
 * contest-only meta layer. No store build imports this file, so submitted
 * Pikabu / VK Play / RuStore packages are untouched.
 */
import { COLORS, TUNING, plural } from './config.js';
import { createLayout } from './layout.js';
import { Game } from './game.js';
import { AudioEngine } from './audio.js';
import { clampAimAngle } from './physics.js';
import { applyBubbleTheme, BRAND } from './gamejam-theme.js';
import { GAMEJAM_LEVELS, MAX_ROUNDS, levelForRound } from './gamejam-levels.js';
import { ENTRY_COST, DEMO_TOPUP, rewardFor } from './gamejam-economy.js';
import { GamejamStore } from './gamejam-store.js';
import { GamejamRenderer } from './gamejam-renderer.js';

const QA = new URLSearchParams(window.location.search).has('qa');
const $ = (id) => document.getElementById(id);

const el = {
  app: $('app'),
  menu: $('screenMenu'),
  gameScreen: $('screenGame'),
  resultScreen: $('screenResult'),
  play: $('btnPlay'),
  playSub: $('playSub'),
  howto: $('btnHowto'),
  topUp: $('btnTopUp'),
  menuStats: $('menuStats'),
  soundMenu: $('btnSoundMenu'),
  soundGame: $('btnSoundGame'),
  pause: $('btnPause'),
  stage: $('stageWrap'),
  canvas: $('gjCanvas'),
  roundIntro: $('roundIntro'),
  roundIntroLabel: $('roundIntroLabel'),
  roundIntroName: $('roundIntroName'),
  roundIntroSub: $('roundIntroSub'),
  hudRound: $('hudRound'),
  hudShots: $('hudShots'),
  hudScore: $('hudScore'),
  hint: $('gameHint'),
  resultTitle: $('resultTitle'),
  resultSub: $('resultSub'),
  resultReward: $('resultReward'),
  resultRewardUnit: $('resultRewardUnit'),
  resultRewardCard: $('resultRewardCard'),
  resultRounds: $('resultRounds'),
  resultScore: $('resultScore'),
  resultBalance: $('resultBalance'),
  resultBalanceBefore: $('resultBalanceBefore'),
  replay: $('btnReplay'),
  replaySub: $('replaySub'),
  menuBack: $('btnMenu'),
  resultDemoNote: $('resultDemoNote'),
  topUpResult: $('btnTopUpResult'),
  howtoModal: $('howtoModal'),
  howtoClose: $('btnHowtoClose'),
  howtoStart: $('btnHowtoStart'),
  howtoDone: $('btnHowtoDone'),
  pauseModal: $('pauseModal'),
  pauseRound: $('pauseRound'),
  pauseScore: $('pauseScore'),
  resume: $('btnResume'),
  pauseExit: $('btnPauseExit'),
  exitModal: $('exitModal'),
  exitConfirm: $('btnExitConfirm'),
  exitStay: $('btnExitStay'),
  toast: $('toast'),
  confetti: $('confetti'),
};

if (!el.canvas || !el.stage) throw new Error('gamejam: page markup is incomplete');

applyBubbleTheme(COLORS);

const store = new GamejamStore();
const audio = new AudioEngine({ sound: store.settings.sound, music: false });
const renderer = new GamejamRenderer(el.canvas);

let game = null;
let layout = null;
let toastTimer = 0;
let resizeQueued = false;
let lastBounceSoundAt = 0;

const state = {
  screen: 'menu',
  levelIndex: 0,
  cleared: 0,
  totalScore: 0,
  run: null,
  result: null,
  paused: false,
  resolving: false,
  settling: false,
  howtoStartAfter: false,
  flying: null,
  aiming: false,
  pointerId: null,
  aimAngle: -Math.PI / 2,
  aimTrace: null,
  nextHovered: false,
  introUntil: 0,
  introTimer: 0,
  resolveTimer: 0,
  lastCancelToast: 0,
};

/* ------------------------------------------------------------------ boot */

renderSound();
renderMenu();
showScreen('menu');
startLoop();

/* ---------------------------------------------------------------- render */

function setWallets() {
  for (const node of document.querySelectorAll('[data-wallet]')) {
    node.textContent = String(store.balance);
  }
}

function renderSound() {
  const on = store.settings.sound;
  for (const button of [el.soundMenu, el.soundGame]) {
    if (!button) continue;
    const use = button.querySelector('use');
    if (use) use.setAttribute('href', on ? '#i-sound' : '#i-sound-off');
    button.setAttribute('aria-pressed', String(on));
    button.setAttribute('aria-label', on ? 'Выключить звук' : 'Включить звук');
  }
}

function renderMenu() {
  setWallets();
  const enough = store.balance >= ENTRY_COST;
  el.play.classList.toggle('is-warn', !enough);
  el.playSub.textContent = enough
    ? `${ENTRY_COST} пуговок · 3 раунда`
    : `Нужно ${ENTRY_COST} · возьми демо +50`;

  if (store.state.stats.runs > 0) {
    el.menuStats.hidden = false;
    el.menuStats.textContent =
      `Лучший результат: ${store.state.stats.bestRounds}/${MAX_ROUNDS} · ` +
      `${store.state.stats.bestScore} ${plural(store.state.stats.bestScore, 'очко', 'очка', 'очков')}`;
  } else {
    el.menuStats.hidden = true;
  }
}

function showScreen(name) {
  state.screen = name;
  for (const screen of document.querySelectorAll('.gj-screen')) {
    screen.classList.toggle('is-active', screen.dataset.screen === name);
  }
  document.body.dataset.screen = name;
  if (name === 'menu') renderMenu();
  if (name === 'game') requestAnimationFrame(resizeStage);
}

function makeView() {
  return {
    aimAngle: state.aimAngle,
    aiming: state.aiming,
    aimTrace: state.aimTrace,
    flying: state.flying,
    nextHovered: state.nextHovered,
    boosterMode: null,
    hoverCell: null,
    rainbow: false,
    rocket: false,
  };
}

/* --------------------------------------------------------------- lifecycle */

function startLoop() {
  let last = performance.now();
  const frame = (ts) => {
    requestAnimationFrame(frame);
    let dt = (ts - last) / 1000;
    last = ts;
    if (!Number.isFinite(dt) || dt <= 0) dt = 1 / 60;
    dt = Math.min(dt, 0.05);
    renderer.update(dt);
    updateGame(dt);
    if (game && state.screen === 'game') renderer.draw(makeView());
  };
  requestAnimationFrame(frame);
}

function updateGame(dt) {
  if (!game || state.screen !== 'game' || state.paused) return;
  if (state.flying) {
    const trace = state.flying.trace;
    const length = Math.max(1, trace.length);
    const previous = state.flying.progress;
    const next = Math.min(1, previous + (TUNING.shotSpeed * dt) / length);
    for (const bounce of trace.bouncePoints || []) {
      const at = bounce.distance / length;
      if (at > previous && at <= next) {
        renderer.addParticles(bounce.x, bounce.y, trace.shotColor || 'blue', 4, 0.35);
        if (performance.now() - lastBounceSoundAt > 70) {
          audio.play('bounce');
          lastBounceSoundAt = performance.now();
        }
      }
    }
    state.flying.progress = next;
    if (next >= 1) finishFlight();
    return;
  }
  if (game.phase === 'aim' && !state.aimTrace) refreshAim();
}

function refreshAim() {
  if (!game || game.phase !== 'aim' || state.flying) {
    state.aimTrace = null;
    return;
  }
  state.aimAngle = clampAimAngle(state.aimAngle);
  state.aimTrace = game.createShot(state.aimAngle);
}

function updateHud() {
  setWallets();
  el.hudRound.textContent = String(state.levelIndex + 1);
  el.hudShots.textContent = game ? String(game.shots) : '—';
  el.hudScore.textContent = String(state.totalScore);
  el.pause.disabled = !game || state.screen !== 'game';
  el.hint.textContent = game && game.stats.shots < 2
    ? 'Собери три одинаковые'
    : 'Отпусти палец выше пунктира';
}

/* ------------------------------------------------------------------- run */

function requestPlay() {
  if (state.screen !== 'menu') return;
  if (store.balance < ENTRY_COST) {
    showToast(`Не хватает ${ENTRY_COST - store.balance} пуговок — возьми демо +50`);
    pulseTopUp();
    return;
  }
  if (!store.settings.tutorialSeen) {
    openHowto(true);
    return;
  }
  startRun();
}

function startRun() {
  clearTimeout(state.resolveTimer);
  const run = store.beginRun();
  if (!run) {
    if (store.balance < ENTRY_COST) {
      showToast(`Не хватает ${ENTRY_COST - store.balance} пуговок`);
      pulseTopUp();
    } else {
      showToast('Сессия уже идёт');
    }
    return;
  }
  unlockAudio();
  hideAllModals();
  state.run = run;
  state.result = null;
  state.cleared = 0;
  state.totalScore = 0;
  state.levelIndex = 0;
  state.paused = false;
  state.resolving = false;
  state.settling = false;
  state.flying = null;
  showScreen('game');
  requestAnimationFrame(() => startRound(0));
}

function startRound(index) {
  clearTimeout(state.introTimer);
  clearTimeout(state.resolveTimer);
  const level = levelForRound(index);
  state.levelIndex = index;
  state.flying = null;
  state.aiming = false;
  state.pointerId = null;
  state.aimTrace = null;
  state.aimAngle = -Math.PI / 2;
  state.nextHovered = false;
  state.paused = false;
  state.resolving = false;

  const rect = el.canvas.getBoundingClientRect();
  const width = rect.width > 40 ? rect.width : Math.max(280, window.innerWidth - 24);
  const height = rect.height > 40 ? rect.height : Math.max(360, window.innerHeight * 0.62);
  layout = createLayout(width, height, level.rows.length);
  game = new Game({ level, layout, rng: Math.random });
  renderer.resize(width, height);
  renderer.setLevel(game);
  state.introUntil = performance.now() + 900;
  el.roundIntro.hidden = false;
  el.roundIntroLabel.textContent = `Раунд ${index + 1}`;
  el.roundIntroName.textContent = level.name;
  el.roundIntroSub.textContent = level.subtitle;
  state.introTimer = setTimeout(() => {
    if (state.screen === 'game') el.roundIntro.hidden = true;
  }, 900);
  updateHud();
  refreshAim();
}

function nextRound() {
  if (state.screen !== 'game' || !state.run) return;
  if (state.paused) {
    state.resolveTimer = setTimeout(nextRound, 300);
    return;
  }
  const next = state.levelIndex + 1;
  if (next >= MAX_ROUNDS) {
    endRun();
    return;
  }
  startRound(next);
}

function endRun() {
  if (!state.run || state.settling) return;
  state.settling = true;
  clearTimeout(state.resolveTimer);
  const result = store.settleRun(state.cleared, state.totalScore);
  const cleared = state.cleared;
  state.run = null;
  state.resolving = false;
  state.paused = false;
  game = null;
  state.settling = false;
  if (!result) {
    showScreen('menu');
    return;
  }
  state.result = result;
  renderResult(result, { confetti: result.reward > 0 });
  showScreen('result');
  audio.play(cleared > 0 ? 'win' : 'lose');
}

function renderResult(result, { confetti = false } = {}) {
  const titles = {
    0: 'Пуговки рассыпались',
    1: 'Один раунд в копилке',
    2: 'Почти до витрины',
    3: 'Все три раунда!',
  };
  const subs = {
    0: 'Ничего страшного — попробуй ещё раз. Награда за следующую сессию будет выше.',
    1: 'Ты справился с разминкой. Ещё немного — и заберёшь пять или четырнадцать пуговок.',
    2: 'До полного комплекта не хватило одного раунда. Очень близко!',
    3: 'Отличная работа: все три раунда прошли, пуговки в копилке.',
  };
  el.resultTitle.textContent = titles[result.cleared] || titles[0];
  el.resultSub.textContent = subs[result.cleared] || subs[0];
  el.resultReward.textContent = String(result.reward);
  el.resultRewardUnit.textContent = plural(result.reward, 'пуговка', 'пуговки', 'пуговок');
  el.resultRewardCard.classList.toggle('is-zero', result.reward === 0);
  el.resultRounds.textContent = `${result.cleared}/${MAX_ROUNDS}`;
  el.resultScore.textContent = String(result.score);
  el.resultBalance.textContent = String(store.balance);
  el.resultBalanceBefore.textContent = `было ${result.balanceBefore}`;

  const enough = store.balance >= ENTRY_COST;
  el.replay.disabled = !enough;
  el.replay.classList.toggle('is-warn', !enough);
  el.replaySub.textContent = enough
    ? `${ENTRY_COST} пуговок · 3 раунда`
    : `Нужно ${ENTRY_COST} · возьми демо`;
  el.resultDemoNote.hidden = enough;
  el.resultScreen.scrollTop = 0;

  if (confetti) launchConfetti(result.cleared === MAX_ROUNDS ? 26 : 14);
  else el.confetti.replaceChildren();
}

/* ------------------------------------------------------------------ shot */

function handleShotResult(result) {
  if (!layout || !result) return;
  const R = layout.radius;
  if (result.popped.length) {
    renderer.popCells(result.popped, result.shotColor);
    const average = result.popped.reduce(
      (acc, cell) => ({
        x: acc.x + layout.cellX(cell.r, cell.c),
        y: acc.y + layout.cellY(cell.r),
      }),
      { x: 0, y: 0 },
    );
    average.x /= result.popped.length;
    average.y /= result.popped.length;
    renderer.addFloater(average.x, average.y - R * 0.4, `+${result.scoreGain}`, BRAND.navy);
    renderer.shake(3 + Math.min(7, result.popped.length * 0.6));
    audio.play('pop', { combo: result.popped.length });
  } else if (result.placed) {
    const x = layout.cellX(result.placed.r, result.placed.c);
    const y = layout.cellY(result.placed.r);
    renderer.ring(x, y, result.shotColor, R * 1.5);
    renderer.addParticles(x, y, result.shotColor, 3, 0.35);
    audio.play(result.bounces ? 'bounce' : 'place');
  }

  if (result.falling.length) {
    renderer.fallCells(result.falling);
    audio.play('fall');
    const average = result.falling.reduce(
      (acc, cell) => ({
        x: acc.x + layout.cellX(cell.r, cell.c),
        y: acc.y + layout.cellY(cell.r),
      }),
      { x: 0, y: 0 },
    );
    average.x /= result.falling.length;
    average.y /= result.falling.length;
    renderer.addFloater(average.x, average.y, `+${result.falling.length * 15}`, BRAND.coralDark);
  }

  state.totalScore += result.scoreGain;
  updateHud();
}

function finishFlight() {
  if (!game || !state.flying) return;
  const trace = state.flying.trace;
  state.flying = null;
  const result = game.applyShot(trace);
  if (!result) {
    refreshAim();
    return;
  }
  handleShotResult(result);
  if (game.phase === 'won') {
    state.resolving = true;
    state.cleared = Math.min(MAX_ROUNDS, state.cleared + 1);
    state.totalScore += Math.max(0, game.shots) * 10;
    updateHud();
    audio.play('bonus');
    state.resolveTimer = setTimeout(nextRound, 850);
  } else if (game.phase === 'lost') {
    state.resolving = true;
    state.resolveTimer = setTimeout(endRun, 950);
  } else {
    refreshAim();
  }
}

function shoot() {
  if (!game || state.paused || state.resolving || state.flying || game.phase !== 'aim') return;
  if (performance.now() < state.introUntil) return;
  const trace = game.createShot(state.aimAngle);
  if (!trace || !trace.snap) {
    showToast('Наведись на поле и отпусти выше пунктира');
    return;
  }
  state.flying = { trace, progress: 0 };
  state.aiming = false;
  state.aimTrace = null;
  state.nextHovered = false;
  audio.play('shoot');
}

function swapBubbles() {
  if (!game || state.paused || state.resolving || state.flying || game.phase !== 'aim') return;
  if (game.swap()) {
    audio.play('swap');
    refreshAim();
    updateHud();
  }
}

/* ----------------------------------------------------------------- input */

function canvasPoint(event) {
  const rect = el.canvas.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

function angleFromPoint(point) {
  return clampAimAngle(Math.atan2(point.y - layout.shooterY, point.x - layout.shooterX));
}

function nearNext(point) {
  if (!game || !layout) return false;
  const next = renderer.getNextBubblePosition();
  return Math.hypot(point.x - next.x, point.y - next.y) <= layout.radius * 1.55;
}

function onPointerDown(event) {
  if (!game || state.screen !== 'game' || state.paused || state.resolving || state.flying) return;
  if (event.button !== undefined && event.button !== 0) return;
  unlockAudio();
  const point = canvasPoint(event);
  if (nearNext(point)) {
    swapBubbles();
    return;
  }
  state.aiming = true;
  state.pointerId = event.pointerId;
  state.aimAngle = angleFromPoint(point);
  state.nextHovered = false;
  refreshAim();
  try {
    el.canvas.setPointerCapture(event.pointerId);
  } catch {
    /* older browsers without pointer capture still deliver a canvas release */
  }
  event.preventDefault();
}

function onPointerMove(event) {
  if (!game || !layout || state.screen !== 'game' || state.paused) return;
  const point = canvasPoint(event);
  if (state.aiming && event.pointerId === state.pointerId) {
    state.aimAngle = angleFromPoint(point);
    refreshAim();
  } else {
    state.nextHovered = nearNext(point);
  }
}

function onPointerUp(event) {
  if (!state.aiming || event.pointerId !== state.pointerId) {
    if (game && layout) state.nextHovered = false;
    return;
  }
  const point = canvasPoint(event);
  state.aiming = false;
  state.pointerId = null;
  try {
    el.canvas.releasePointerCapture(event.pointerId);
  } catch {
    /* ignore */
  }
  if (point.y <= layout.dangerY) {
    shoot();
  } else {
    state.aimTrace = null;
    if (performance.now() - state.lastCancelToast > 1800) {
      showToast('Отменено: отпусти палец выше пунктира');
      state.lastCancelToast = performance.now();
    }
    refreshAim();
  }
}

function onPointerCancel() {
  state.aiming = false;
  state.pointerId = null;
  refreshAim();
}

function onKeyDown(event) {
  if (event.defaultPrevented) return;
  const tag = event.target?.tagName;
  if (tag === 'BUTTON' || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'A') return;

  if (state.screen === 'game') {
    if (event.key === 'Escape') {
      event.preventDefault();
      if (!el.exitModal.hidden) {
        closeModal(el.exitModal);
        if (game) openModal(el.pauseModal);
      } else if (!el.pauseModal.hidden) {
        resumeGame();
      } else {
        pauseGame();
      }
      return;
    }
    if (!game || state.paused) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      state.aimAngle = clampAimAngle(state.aimAngle + (event.key === 'ArrowLeft' ? -0.045 : 0.045));
      refreshAim();
      return;
    }
    if (event.key === ' ' || event.key === 'ArrowUp') {
      event.preventDefault();
      shoot();
      return;
    }
    if (event.key === 's' || event.key === 'S' || event.key === 'ы' || event.key === 'Ы') {
      event.preventDefault();
      swapBubbles();
    }
    return;
  }

  if (event.key === 'Escape') {
    if (!el.exitModal.hidden) {
      event.preventDefault();
      closeModal(el.exitModal);
      if (state.screen === 'game' && game) openModal(el.pauseModal);
    } else if (!el.howtoModal.hidden) {
      event.preventDefault();
      closeHowto();
    }
  }
}

/* -------------------------------------------------------------- pause etc */

function pauseGame() {
  if (state.screen !== 'game' || !game || state.paused || state.resolving) return;
  state.paused = true;
  el.pauseRound.textContent = String(state.levelIndex + 1);
  el.pauseScore.textContent = String(state.totalScore);
  openModal(el.pauseModal);
  audio.play('click');
}

function resumeGame() {
  if (!state.paused) return;
  state.paused = false;
  closeModal(el.pauseModal);
  refreshAim();
}

function askExit() {
  if (state.screen !== 'game') return;
  closeModal(el.pauseModal);
  openModal(el.exitModal);
}

function confirmExit() {
  closeModal(el.exitModal);
  store.abandonRun();
  state.run = null;
  state.paused = false;
  state.resolving = false;
  state.flying = null;
  game = null;
  showScreen('menu');
  showToast('Попытка сгорела — 10 пуговок не возвращаются');
}

/* --------------------------------------------------------------- howto etc */

function openHowto(startAfter) {
  state.howtoStartAfter = Boolean(startAfter);
  el.howtoStart.hidden = !startAfter;
  el.howtoDone.textContent = startAfter ? 'Не сейчас' : 'Понятно';
  el.howtoStart.textContent = `Начать за ${ENTRY_COST}`;
  openModal(el.howtoModal);
}

function closeHowto({ start = false } = {}) {
  const shouldStart = start && state.howtoStartAfter;
  state.howtoStartAfter = false;
  closeModal(el.howtoModal);
  store.markTutorialSeen();
  if (shouldStart) startRun();
}

/* --------------------------------------------------------------- top-up */

function topUpDemo() {
  const balance = store.topUpDemo(DEMO_TOPUP);
  setWallets();
  renderMenu();
  if (state.screen === 'result' && state.result) {
    state.result.balance = balance;
    renderResult(state.result, { confetti: false });
  }
  showToast(`+${DEMO_TOPUP} демо-пуговок`);
}

function pulseTopUp() {
  const target = state.screen === 'result' ? el.topUpResult : el.topUp;
  if (!target) return;
  target.focus({ preventScroll: false });
}

/* --------------------------------------------------------------- modals */

function openModal(modal) {
  if (!modal) return;
  modal.hidden = false;
  document.body.classList.add('is-modal');
  const focusable = modal.querySelector('button:not([hidden]):not(:disabled)');
  if (focusable) requestAnimationFrame(() => focusable.focus({ preventScroll: true }));
}

function closeModal(modal) {
  if (!modal) return;
  modal.hidden = true;
  const open = [...document.querySelectorAll('.gj-modal')].some((node) => !node.hidden);
  if (!open) document.body.classList.remove('is-modal');
}

function hideAllModals() {
  for (const modal of document.querySelectorAll('.gj-modal')) modal.hidden = true;
  document.body.classList.remove('is-modal');
}

/* ---------------------------------------------------------------- toast */

function showToast(text) {
  el.toast.textContent = text;
  el.toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.remove('is-visible'), 2400);
}

function launchConfetti(count) {
  const colors = [BRAND.coral, BRAND.violet, BRAND.yellow, '#2F9E5F', '#3B72D9', '#8A5CD6'];
  el.confetti.replaceChildren();
  for (let i = 0; i < count; i += 1) {
    const piece = document.createElement('i');
    piece.style.setProperty('--c', colors[i % colors.length]);
    piece.style.left = `${8 + Math.random() * 84}%`;
    piece.style.setProperty('--dx', `${Math.round(Math.random() * 140 - 70)}px`);
    piece.style.setProperty('--rot', `${Math.round(Math.random() * 720 - 360)}deg`);
    piece.style.setProperty('--t', `${(1.8 + Math.random() * 1.2).toFixed(2)}s`);
    piece.style.setProperty('--d', `${(Math.random() * 0.45).toFixed(2)}s`);
    el.confetti.appendChild(piece);
  }
  setTimeout(() => el.confetti.replaceChildren(), 3400);
}

/* --------------------------------------------------------------- audio */

function unlockAudio() {
  if (audio.unlocked) return;
  audio.unlock().catch(() => {});
}

function toggleSound() {
  const next = !store.settings.sound;
  store.setSound(next);
  audio.setSettings({ sound: next });
  if (next) {
    unlockAudio();
    audio.play('click');
  }
  renderSound();
}

/* --------------------------------------------------------------- resize */

function resizeStage() {
  if (state.screen !== 'game' || !game) return;
  const rect = el.canvas.getBoundingClientRect();
  if (rect.width < 40 || rect.height < 40) return;
  renderer.resize(rect.width, rect.height);
  layout = createLayout(rect.width, rect.height, game.level.rows.length);
  game.layout = layout;
  renderer.layout = layout;
  game.grid.ensureCapacity(layout.maxRows);
  renderer.sprites.clear();
  renderer.ensureSprites();
  refreshAim();
}

function queueResize() {
  if (resizeQueued) return;
  resizeQueued = true;
  requestAnimationFrame(() => {
    resizeQueued = false;
    resizeStage();
  });
}

/* ---------------------------------------------------------------- events */

el.play.addEventListener('click', requestPlay);
el.howto.addEventListener('click', () => openHowto(false));
el.topUp.addEventListener('click', topUpDemo);
el.topUpResult.addEventListener('click', topUpDemo);
el.soundMenu.addEventListener('click', toggleSound);
el.soundGame.addEventListener('click', toggleSound);
el.pause.addEventListener('click', pauseGame);
el.resume.addEventListener('click', resumeGame);
el.pauseExit.addEventListener('click', askExit);
el.exitStay.addEventListener('click', () => {
  closeModal(el.exitModal);
  openModal(el.pauseModal);
});
el.exitConfirm.addEventListener('click', confirmExit);
el.howtoClose.addEventListener('click', () => closeHowto());
el.howtoDone.addEventListener('click', () => closeHowto());
el.howtoStart.addEventListener('click', () => closeHowto({ start: true }));

el.replay.addEventListener('click', () => {
  if (store.balance < ENTRY_COST) {
    showToast(`Не хватает ${ENTRY_COST - store.balance} пуговок — возьми демо +50`);
    pulseTopUp();
    return;
  }
  startRun();
});
el.menuBack.addEventListener('click', () => {
  state.result = null;
  showScreen('menu');
});

el.canvas.addEventListener('pointerdown', onPointerDown);
el.canvas.addEventListener('pointermove', onPointerMove);
el.canvas.addEventListener('pointerup', onPointerUp);
el.canvas.addEventListener('pointercancel', onPointerCancel);
el.canvas.addEventListener('contextmenu', (event) => event.preventDefault());
window.addEventListener('keydown', onKeyDown);
window.addEventListener('resize', queueResize);
window.addEventListener('orientationchange', () => setTimeout(queueResize, 120));
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.screen === 'game' && !state.paused && game) pauseGame();
});

if (typeof ResizeObserver === 'function') {
  const observer = new ResizeObserver(queueResize);
  observer.observe(el.stage);
}

/* ------------------------------------------------------------------- qa */

if (QA) {
  window.__gamejam = {
    get state() {
      return state;
    },
    get game() {
      return game;
    },
    get layout() {
      return layout;
    },
    get store() {
      return store;
    },
    startRun,
    startRound,
    endRun,
    debug: {
      setBalance(value) {
        store.state.balance = Math.max(0, Math.floor(Number(value) || 0));
        store.write();
        setWallets();
        renderMenu();
        if (state.screen === 'result' && state.result) {
          state.result.balance = store.balance;
          renderResult(state.result, { confetti: false });
        }
      },
      forceWin() {
        if (!game || state.screen !== 'game' || state.resolving) return false;
        const cells = [];
        game.grid.forEachOccupied((color, r, c) => cells.push({ r, c }));
        if (cells.length) game.grid.removeCells(cells);
        game.phase = 'won';
        game.stars = 3;
        state.resolving = true;
        state.cleared = Math.min(MAX_ROUNDS, state.cleared + 1);
        state.totalScore += 500 + Math.max(0, game.shots) * 10;
        updateHud();
        clearTimeout(state.resolveTimer);
        state.resolveTimer = setTimeout(() => {
          state.resolving = false;
          nextRound();
        }, 80);
        return true;
      },
      forceLose() {
        if (!game || state.screen !== 'game' || state.resolving) return false;
        game.phase = 'lost';
        game.loseReason = 'shots';
        state.resolving = true;
        clearTimeout(state.resolveTimer);
        state.resolveTimer = setTimeout(endRun, 80);
        return true;
      },
      addScore(value) {
        state.totalScore += Math.max(0, Math.floor(Number(value) || 0));
        updateHud();
      },
      clearSave() {
        store.reset();
        window.location.reload();
      },
    },
  };
}
