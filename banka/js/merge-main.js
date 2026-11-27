/**
 * Composition root for «Банка пуговиц».
 *
 * Wires the pure game (merge-rules.js) to screens, input, sound and storage.
 * The loop steps the simulation at exactly 1/120 s and draws at the display
 * rate, so a 60 Hz phone and a 120 Hz phone see the same game.
 */
import { createGame } from './merge-rules.js';
import { LEVELS, MAX_LEVEL } from './merge-levels.js';
import { MergeRenderer } from './merge-renderer.js';
import { MergeStore } from './merge-store.js';
import { WORLD } from './merge-layout.js';
import { ENTRY_COST, DEMO_TOPUP, SCORE_THRESHOLDS, REWARD_BY_TIER, rewardForScore, tierForScore, canStart } from './merge-economy.js';
import { AudioEngine } from './audio.js';

const QA = new URLSearchParams(window.location.search).has('qa');
const $ = (id) => document.getElementById(id);

const el = {
  app: $('app'),
  canvas: $('mgCanvas'),
  stage: $('mgStage'),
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
  hudScore: $('hudScore'),
  hudBest: $('hudBest'),
  hudNext: $('hudNext'),
  hudTier: $('hudTier'),
  hint: $('gameHint'),
  resultTitle: $('resultTitle'),
  resultSub: $('resultSub'),
  resultReward: $('resultReward'),
  resultRewardUnit: $('resultRewardUnit'),
  resultScore: $('resultScore'),
  resultLevel: $('resultLevel'),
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
  pauseScore: $('pauseScore'),
  exitModal: $('exitModal'),
  exitConfirm: $('btnExitConfirm'),
  exitStay: $('btnExitStay'),
  toast: $('toast'),
  confetti: $('confetti'),
};

const store = new MergeStore();
const audio = new AudioEngine({ sound: store.settings.sound, music: false });
const renderer = new MergeRenderer(el.canvas);

const state = {
  screen: 'menu',
  paused: false,
  game: null,
  dropperX: WORLD.jarWidth / 2,
  aiming: false,
  settled: false,
  lastTime: 0,
  accumulator: 0,
  scoreShown: -1,
  overTimer: null,
  howtoStartAfter: false,
};

const STEP = 1 / 120;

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

function renderMenu() {
  setWallets();
  renderSound();
  const best = store.stats.bestScore;
  if (el.menuBest) el.menuBest.textContent = String(best);
  if (el.menuStats) {
    const runs = store.stats.runs;
    el.menuStats.hidden = runs === 0;
    el.menuStats.textContent = runs
      ? `Партий: ${runs} · лучший результат: ${best} · лучшая пуговка: ${LEVELS[store.stats.bestLevel]?.name ?? '—'}`
      : '';
  }
  const enough = canStart(store.balance);
  el.play.classList.toggle('is-disabled', !enough);
  el.play.setAttribute('aria-disabled', String(!enough));
  el.playSub.textContent = enough ? `10 пуговок · партия 1–3 минуты` : 'Не хватает пуговок — возьмите демо';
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
  el.toast.className = `mg-toast is-visible${tone ? ` mg-toast--${tone}` : ''}`;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => {
    el.toast.className = 'mg-toast';
  }, 2600);
}

function confetti(count = 40) {
  if (!el.confetti) return;
  const colors = ['#E8623E', '#6260C6', '#FED78C', '#7FC8A9', '#D2D0FF'];
  for (let i = 0; i < count; i += 1) {
    const piece = document.createElement('i');
    piece.style.left = `${30 + Math.random() * 40}%`;
    piece.style.background = colors[i % colors.length];
    piece.style.setProperty('--dx', `${(Math.random() - 0.5) * 260}px`);
    piece.style.setProperty('--delay', `${Math.random() * 0.25}s`);
    piece.style.setProperty('--spin', `${Math.random() * 720 - 360}deg`);
    el.confetti.appendChild(piece);
    setTimeout(() => piece.remove(), 2200);
  }
}

/* -------------------------------------------------------------- layout/size */

function stageSize() {
  const rect = el.stage.getBoundingClientRect();
  const width = rect.width > 60 ? rect.width : Math.max(280, window.innerWidth - 24);
  const height = rect.height > 60 ? rect.height : Math.max(320, window.innerHeight * 0.6);
  return { width, height };
}

function resizeStage() {
  const { width, height } = stageSize();
  const dpr = window.devicePixelRatio || 1;
  renderer.resize(width, height, dpr);
  drawFrame();
}

function queueResize() {
  requestAnimationFrame(() => {
    resizeStage();
    if (state.game) state.dropperX = Math.min(WORLD.jarWidth - 20, Math.max(20, state.dropperX));
  });
}

/* ------------------------------------------------------------------- session */

function requestPlay() {
  if (state.screen === 'result') {
    // allowed: replay from the result screen
  }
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
  clearTimeout(state.overTimer);
  state.game = createGame({
    width: WORLD.jarWidth,
    height: WORLD.jarHeight,
    corner: WORLD.corner,
  });
  state.dropperX = WORLD.jarWidth / 2;
  state.accumulator = 0;
  state.settled = false;
  state.paused = false;
  state.scoreShown = -1;
  state.aiming = false;
  el.hint.textContent = 'Тапни по банке — пуговка упадёт туда';
  setWallets();
  updateHud();
  showScreen('game');
  resizeStage();
  audio.unlock().catch(() => {});
  audio.play('click');
}

function endRun() {
  if (!state.game || state.settled) return;
  state.settled = true;
  const stats = state.game.stats;
  const result = store.settleRun(stats.score, stats.maxLevel);
  if (!result) return;
  renderResult(result, { confetti: result.reward >= 7 });
}

function renderResult(result, { confetti: withConfetti = false } = {}) {
  const tier = tierForScore(result.score);
  const titles = [
    'Банка почти пустая',
    'Неплохо для разминки',
    'Плотная банка!',
    'Золотая пуговица!',
  ];
  const subs = [
    'Собери 200 очков — и банка начнёт возвращать пуговки.',
    'Ещё немного — и награда будет больше.',
    'Хороший результат: банка собрана плотно.',
    'Отличная партия: восьмой уровень — вершина цепочки.',
  ];
  el.resultTitle.textContent = titles[tier];
  el.resultSub.textContent = subs[tier];
  el.resultReward.textContent = String(result.reward);
  el.resultRewardUnit.textContent = result.reward === 18 ? 'пуговок' : 'пуговки';
  el.resultScore.textContent = String(result.score);
  el.resultLevel.textContent = LEVELS[result.maxLevel]?.name ?? '—';
  el.resultBest.textContent = String(Math.max(store.stats.bestScore, result.score));
  el.resultBalance.textContent = String(result.balance);
  el.resultBalanceBefore.textContent = `было ${result.balanceBefore}`;

  const enough = canStart(store.balance);
  el.replay.classList.toggle('is-disabled', !enough);
  el.replay.setAttribute('aria-disabled', String(!enough));
  el.replaySub.textContent = enough ? '10 пуговок · ещё одна партия' : 'Не хватает пуговок';
  el.resultDemoNote.hidden = enough;
  showScreen('result');
  setWallets();
  if (withConfetti) confetti(46);
  audio.play(result.reward >= 7 ? 'win' : 'click');
}

/* ---------------------------------------------------------------- game logic */

function updateHud() {
  if (!state.game) return;
  const score = state.game.score;
  if (score !== state.scoreShown) {
    state.scoreShown = score;
    el.hudScore.textContent = String(score);
  }
  el.hudBest.textContent = String(Math.max(store.stats.bestScore, score));
  const next = state.game.nextLevel;
  el.hudNext.textContent = LEVELS[next]?.name ?? '—';
  const tier = tierForScore(score);
  if (tier >= 3) el.hudTier.textContent = 'максимум';
  else el.hudTier.textContent = `${Math.max(0, SCORE_THRESHOLDS[tier] - score)} до +${REWARD_BY_TIER[tier + 1]}`;
}

function handleEvents(events) {
  for (const event of events) {
    if (event.type === 'drop') {
      audio.play('place');
    } else if (event.type === 'merge') {
      audio.play('pop', { combo: event.level });
      renderer.addMergeFx(event.x, event.y, event.level);
      renderer.addPopup(event.x, event.y - 12, `+${event.points}`, '#1F2742');
      if (event.level >= 5) renderer.addGoldenFx(event.x, event.y);
    } else if (event.type === 'golden') {
      audio.play('win');
      renderer.addGoldenFx(event.x, event.y);
      renderer.addPopup(event.x, event.y - 16, `+${event.points}`, '#B8860B');
    } else if (event.type === 'over') {
      state.paused = true;
      audio.play('lose');
      el.hint.textContent = 'Банка переполнена';
      state.overTimer = setTimeout(() => endRun(), 850);
    }
  }
}

function stepGame(dt) {
  if (!state.game) return;
  const events = state.game.update(dt);
  if (events.length) handleEvents(events);
  updateHud();
}

function canDrop() {
  return Boolean(
    state.game &&
      !state.game.gameOver &&
      !state.paused &&
      state.screen === 'game' &&
      !document.querySelector('.mg-modal:not([hidden])'),
  );
}

function dropAt(worldX) {
  if (!canDrop()) return null;
  const body = state.game.drop(worldX);
  if (body) state.dropperX = body.x;
  return body;
}

/* ---------------------------------------------------------------------- loop */

function drawFrame() {
  if (!state.game) return;
  renderer.draw({
    game: state.game,
    dropperX: state.dropperX,
    aiming: state.aiming,
    showDropper: !state.game.gameOver && state.screen === 'game',
  });
}

function frame(timestamp) {
  requestAnimationFrame(frame);
  const last = state.lastTime || timestamp;
  const dt = Math.min(0.05, Math.max(0, (timestamp - last) / 1000));
  state.lastTime = timestamp;

  if (state.screen === 'game' && state.game && !state.paused) {
    state.accumulator += dt;
    let guard = 0;
    while (state.accumulator >= STEP && guard < 8) {
      stepGame(STEP);
      state.accumulator -= STEP;
      guard += 1;
    }
    if (guard >= 8) state.accumulator = 0;
    renderer.update(dt);
    drawFrame();
  } else if (state.screen === 'game' && state.game) {
    renderer.update(dt);
    drawFrame();
  }
}

requestAnimationFrame(frame);

/* ------------------------------------------------------------------- input */

function canvasPoint(event) {
  const rect = el.canvas.getBoundingClientRect();
  return { x: event.clientX - rect.left };
}

function worldXFromStage(stageX) {
  return (stageX - renderer.view.offsetX) / renderer.view.scale;
}

function onPointerDown(event) {
  if (!canDrop()) return;
  event.preventDefault();
  state.aiming = true;
  state.dropperX = Math.max(22, Math.min(WORLD.jarWidth - 22, worldXFromStage(canvasPoint(event).x)));
  drawFrame();
}

function onPointerMove(event) {
  if (!state.aiming || !canDrop()) return;
  state.dropperX = Math.max(22, Math.min(WORLD.jarWidth - 22, worldXFromStage(canvasPoint(event).x)));
  drawFrame();
}

function onPointerUp(event) {
  if (!canDrop()) {
    state.aiming = false;
    return;
  }
  event.preventDefault();
  const x = Math.max(22, Math.min(WORLD.jarWidth - 22, worldXFromStage(canvasPoint(event).x)));
  state.dropperX = x;
  state.aiming = false;
  dropAt(x);
  drawFrame();
}

function onKeyDown(event) {
  const tag = event.target?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  if (state.screen !== 'game') return;
  if (event.key === 'Escape') {
    event.preventDefault();
    if (state.paused && !el.pauseModal.hidden) resumeGame();
    else pauseGame();
    return;
  }
  if (state.paused) return;
  if (event.key === 'ArrowLeft' || event.key === 'a' || event.key === 'ф') {
    event.preventDefault();
    state.dropperX = Math.max(22, state.dropperX - 14);
    drawFrame();
  } else if (event.key === 'ArrowRight' || event.key === 'd' || event.key === 'в') {
    event.preventDefault();
    state.dropperX = Math.min(WORLD.jarWidth - 22, state.dropperX + 14);
    drawFrame();
  } else if (event.key === ' ' || event.key === 'ArrowDown' || event.key === 'Enter') {
    event.preventDefault();
    dropAt(state.dropperX);
    drawFrame();
  }
}

/* ------------------------------------------------------------------ modals */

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
  if (state.screen !== 'game' || !state.game || state.game.gameOver) return;
  state.paused = true;
  el.pauseScore.textContent = String(state.game.score);
  openModal(el.pauseModal);
}

function resumeGame() {
  state.paused = false;
  closeModal(el.pauseModal);
}

function askExit() {
  closeModal(el.pauseModal);
  openModal(el.exitModal);
}

function confirmExit() {
  closeModal(el.exitModal);
  store.abandonRun();
  state.game = null;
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

/* ---------------------------------------------------------------- bindings */

el.play.addEventListener('click', requestPlay);
el.howto.addEventListener('click', () => openHowto(false));
el.topUp.addEventListener('click', topUpDemo);
el.topUpResult?.addEventListener('click', topUpDemo);
el.soundMenu.addEventListener('click', toggleSound);
el.soundGame.addEventListener('click', toggleSound);
el.pause.addEventListener('click', pauseGame);
el.resume.addEventListener('click', resumeGame);
el.pauseExit.addEventListener('click', askExit);
el.exitStay.addEventListener('click', () => {
  closeModal(el.exitModal);
});
el.exitConfirm.addEventListener('click', confirmExit);
el.howtoClose.addEventListener('click', () => closeHowto());
el.howtoDone.addEventListener('click', () => closeHowto());
el.howtoStart.addEventListener('click', () => closeHowto({ start: true }));
el.replay.addEventListener('click', () => {
  if (!canStart(store.balance)) {
    toast('Не хватает пуговок. Возьмите демо +50.', 'warn');
    return;
  }
  startRun();
});
el.backToMenu.addEventListener('click', () => {
  state.game = null;
  showScreen('menu');
});

el.canvas.addEventListener('pointerdown', onPointerDown);
el.canvas.addEventListener('pointermove', onPointerMove);
el.canvas.addEventListener('pointerup', onPointerUp);
el.canvas.addEventListener('pointercancel', () => {
  state.aiming = false;
});
el.canvas.addEventListener('contextmenu', (event) => event.preventDefault());
window.addEventListener('keydown', onKeyDown);
window.addEventListener('resize', queueResize);
window.addEventListener('orientationchange', () => setTimeout(queueResize, 140));
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.screen === 'game' && state.game && !state.game.gameOver) pauseGame();
});
if ('ResizeObserver' in window) {
  const observer = new ResizeObserver(() => queueResize());
  observer.observe(el.stage);
}

/* --------------------------------------------------------------------- boot */

// A run left over from a previous page load was already charged. Close it
// without paying twice: the attempt is lost, exactly as the rules say.
if (store.hasActiveRun) store.settleRun(0, 0);
renderMenu();
renderSound();
setWallets();

if (QA) {
  window.__merge = {
    state,
    store,
    renderer,
    get game() {
      return state.game;
    },
    startRun,
    endRun,
    dropAt,
    requestPlay,
    forceOverflow() {
      state.game?.debugOverflow();
    },
    setScore(value) {
      if (state.game) state.game.debugSetScore(value);
      updateHud();
    },
    addScore(value) {
      if (state.game) state.game.debugAddScore(value);
      updateHud();
    },
    setNextLevel(level) {
      state.game?.debugSetNextLevel(level);
    },
    tierForScore,
    rewardForScore,
    constants: { ENTRY_COST, WORLD, STEP },
  };
}
