/**
 * Game Scene - Peg Solitaire (PixiJS v8)
 * Progress, economy, and chaos layers are kept local until a real backend is added.
 */

import * as PIXI from 'pixi.js';
import type { Board, Tile, Move, Position } from '../core/board';
import { jokerTargetKind, type Joker } from '../core/joker-system';
import { ProgressStore, playerTitleForLevel, xpRequiredForLevel } from '../core/progress';
import { StatsStore } from '../core/stats';
import { AchievementsStore, ACHIEVEMENTS } from '../core/achievements';
import { AnalyticsQueue } from '../core/analytics';
import {
  DATA_STORAGE_KEYS,
  getBoardTheme,
  isHapticsEnabled,
  isOnboardingSeen,
  isReminderEnabled,
  markOnboardingSeen,
  nextBoardTheme,
  setBoardTheme,
  setHapticsEnabled,
  setReminderEnabled,
  type BoardThemeId,
} from '../core/settings';
import {
  DAILY_CHEST_REWARD,
  SEASON_TIER_COUNT,
  WEEKLY_CHEST_REWARD,
  MissionsStore,
  getDailyMissions,
  getWeeklyMissions,
  seasonTierRequirement,
  seasonTierReward,
  type MissionDef,
  type MissionPeriod,
} from '../core/missions';
import { HINT_COIN_COST, HintStore, suggestMove } from '../core/hint';
import { solveToTarget, type SolverMove } from '../core/solver';
import {
  comboBonusForStreak,
  computeScore,
  formatPoints,
  xpAwardForScore,
  type ScoreBreakdown,
} from '../core/score';
import { EconomyStore, JOKER_PRICES } from '../core/economy';
import { ProfileStore } from '../core/profile';
import { LeaderboardStore, type ScoreMode } from '../core/leaderboard';
import type { ChaosResult } from '../core/chaos';
import { triggerChaos } from '../core/chaos';
import { makeRng } from '../core/rng';
import {
  DailyStore,
  STREAK_FREEZE_MAX,
  STREAK_FREEZE_PRICE,
  dailySeed,
  getDailyScenario,
  scenarioName,
  scenarioTagline,
  scenarioDescription,
  localDateKey,
  type DailyScenario,
} from '../core/daily';
import {
  SEASONS,
  TOTAL_CHAPTERS,
  DEFAULT_JOKERS,
  startNewGame,
  getLevelConfig,
  createDailyClassicBoard,
  starsForResult,
  coinsForStars,
  getChapterSlogan,
  getSeasonName,
  getSeasonSlogan,
  getSeasonDescription,
  clampChapter,
  getSeasonKey,
  type BoardShape,
  type LevelConfig,
} from '../content/levels';
import type { AdProvider } from './ads';
import { DemoAdProvider } from './ads';
import { UIButton, clearContainer, formatStars, makePanel, makeText } from './ui';
import { setVisualTheme, visuals } from './visuals';
import { supportsDailyReminder, syncDailyReminder } from './notifications';
import { openNameDialog } from './name-dialog';
import { jokerGuide, createJokerDemo, type JokerDemoHandle } from './joker-tutorial';
import {
  getMusicMood,
  getMusicStyle,
  isMusicEnabled,
  isMusicPlaying,
  isSoundEnabled,
  setMusicEnabled,
  setMusicMood,
  setMusicStyle,
  setSoundEnabled,
  sfx,
  startMusic,
  type MusicStyle,
} from './sound';
import { shareResultCard } from './share-card';
import {
  CloudError,
  deleteCloudAccount,
  getCloudStatus,
  initCloudSync,
  pushCloudState,
  scheduleCloudPush,
  signInWithGoogle,
  signOutCloud,
  markLocalDataChanged,
} from './cloud';
import { getLocale, setLocale, t } from '../i18n';

const MOVE_DURATION = 240;
const MAX_TILE = 64;
const MIN_TILE = 24;
const DRAG_THRESHOLD = 8;

interface SafeInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

interface BoardPointer {
  pointerId: number;
  origin: Tile;
  startX: number;
  startY: number;
  moved: boolean;
  wasSelected: boolean;
}

interface BoardMetrics {
  compact: boolean;
  short: boolean;
  gap: number;
  tileSize: number;
  step: number;
  boardWidth: number;
  boardHeight: number;
  startX: number;
  startY: number;
}

let app: PIXI.Application;
let board: Board;
let jokerDeck: ReturnType<typeof startNewGame>['jokerDeck'];
let currentConfig: LevelConfig;
let currentChapter = 1;
let resumeChapter = 1;
let selectedTile: Tile | null = null;
let isAnimating = false;
let levelTransitioning = false;
let adProvider: AdProvider = new DemoAdProvider();

// Pre-game countdown: the board stays locked until it finishes so the
// season slogan can be read without the timer already draining.
const COUNTDOWN_MS = 3000;
let countdownRemainingMs = 0;
let countdownHideRemainingMs = 0;
let countdownShownSecond = -1;
let countdownPulse = 0;
let pendingStartChaos = false;
// Scheduled chaos: jokes never fire the instant the countdown ends or a move
// lands. The player first sees the board/move result, gets a warning for the
// opening joke, and only then does the joke play on a clear board.
let pendingChaosAt = 0;
let pendingChaosWarned = false;
let pendingChaosOpening = false;
const OPENING_CHAOS_DELAY_MS = 5200;
const CHAOS_WARN_BEFORE_MS = 1500;
const MOVE_CHAOS_DELAY_MS = 650;
let countdownLayer: PIXI.Container;
let countdownPanel: PIXI.Graphics;
let countdownTitle: PIXI.Text;
let countdownNumber: PIXI.Text;
let countdownSlogan: PIXI.Text;

const progressStore = new ProgressStore();
const economyStore = new EconomyStore();
const dailyStore = new DailyStore();
const profileStore = new ProfileStore();
const leaderboardStore = new LeaderboardStore();
const statsStore = new StatsStore();
const achievementsStore = new AchievementsStore();
const analyticsQueue = new AnalyticsQueue();
const missionsStore = new MissionsStore();
const hintStore = new HintStore();

const SEASON_KEYS = Object.keys(SEASONS).sort(
  (a, b) => Number(a.slice(1)) - Number(b.slice(1))
);
const CHAPTERS_PER_SEASON = 12;

let backdrop: PIXI.Sprite;
let ambient: PIXI.Container;
let boardLayer: PIXI.Container;
let effectLayer: PIXI.Container;
let overlayLayer: PIXI.Container;

let hudRoot: PIXI.Container;
let topBar: PIXI.Graphics;
let chapterText: PIXI.Text;
let seasonText: PIXI.Text;
let sloganText: PIXI.Text;
let infoText: PIXI.Text;
let statusText: PIXI.Text;
let coinText: PIXI.Text;
let starsText: PIXI.Text;
let menuButton: UIButton;
let scenarioButton: UIButton;
let mapButton: UIButton;
let shopButton: UIButton;
let undoButton: UIButton;
let restartButton: UIButton;
let hintButton: UIButton;
let solutionButton: UIButton;
let targetText: PIXI.Text;
let tutorialLayer: PIXI.Container;
let jokerContainer: PIXI.Container;
let adButton: UIButton;

let timeLeft: number | null = null;
let freezeAt: { x: number; y: number } | null = null;
let giftHole: { x: number; y: number } | null = null;
let shieldCharges = 0;
let reverseCharges = 0;
let extraMoveActive = false;
const freeJokers = new Set<string>();
const usedJokers = new Set<string>();

// Live run scoring (see core/score.ts). Only the player's own jumps earn
// capture points; joker/chaos peg removals are handled via bonuses/penalties.
let startingPegs = 0;
/** Per-run move log for cloud score verification (pure jumps only). */
let runMoveLog: Array<{ from: Position; jumpOver: Position; to: Position }> = [];
let runUndoneMoves: Array<{ from: Position; jumpOver: Position; to: Position }> = [];
let runForceMoveUsed = false;
let runSolutionTouched = false;
let adRewardInFlight = false;
let adRewardUsedThisLevel = false;
let runCaptures = 0;
let runComboBonus = 0;
let comboStreak = 0;
let bestComboStreak = 0;
let chaosSurvivedCount = 0;
let chaosBlockedCount = 0;
let chaosReversedCount = 0;
let undoCount = 0;

interface LevelResult {
  stars: number;
  remaining: number;
  passed: boolean;
  score: ScoreBreakdown;
  xpGain: number;
  leveledUp: boolean;
  earnedCoins: number;
  /** Plain-language reason a failed run ended ("3 taş kaldı, hedef ≤2 idi"). */
  failReason: string | null;
}
let lastLevelResult: LevelResult | null = null;
let lastDailyMessage: string | null = null;
let currentOverlay:
  | 'none'
  | 'menu'
  | 'map'
  | 'shop'
  | 'daily'
  | 'leaderboard'
  | 'level-end'
  | 'achievements'
  | 'settings'
  | 'missions'
  | 'joker-info' = 'none';
let jokerInfoJoker: Joker | null = null;
let jokerDemo: JokerDemoHandle | null = null;
let selectedSeasonIndex = 0;
let menuMode = true;
let leaderboardFilter: 'all' | ScoreMode = 'all';
let shakeUntil = 0;
let toastUntil = 0;
let statusPinnedUntil = 0;
let lastAnnouncement: { icon: string; title: string; detail: string; at: number; life: number } | null =
  null;
let toastText: PIXI.Text | null = null;
let chaosRng = makeRng(Date.now());
let safeInsets: SafeInsets = { top: 0, right: 0, bottom: 0, left: 0 };
/** Signature of the last full layout; resize-driven passes skip the heavy
 *  redraw (board/backdrop/overlay rebuild) when nothing measurable changed,
 *  e.g. during visualViewport scroll storms on mobile. */
let lastLayoutSignature = '';
let layoutRafId = 0;
/** Solution playback ("Çözümü Göster"): the solver drives performMove with
 *  scoring/missions/chaos/level-end suppressed until it finishes or the
 *  player taps the board to take over from the current position. */
let solutionPlaying = false;
let solutionFinished = false;
let solutionMoves: SolverMove[] = [];
let solutionIndex = 0;
let solutionTimer: ReturnType<typeof setTimeout> | null = null;
let solutionToken = 0;
/** Solver-backed dead-end warning (PlayInMo-style): after moves that cannot
 *  reach the pass target any more, warn once per position. Verdicts are
 *  cached per serialized board; `budget` results stay silent. */
let lastDeadEndVerdict: 'won' | 'lost' | 'unknown' | null = null;
let deadEndToken = 0;
let deadEndWarnedFor = '';
const deadEndCache = new Map<string, 'won' | 'lost' | 'unknown'>();
/** Desktop keyboard navigation cursor (arrows/WASD + Enter). */
let keyboardCursor: Position | null = null;
let keyboardCursorVisible = false;
let keyboardCursorSprite: PIXI.Sprite | null = null;
let boardPointer: BoardPointer | null = null;
let dragGhost: PIXI.Sprite | null = null;

let dailyMode = false;
/** Friend-duel link state (?duel=YYYY-MM-DD&s=<score>): session-scoped. */
let duelDateKey: string | null = null;
let duelTargetScore: number | null = null;
let dailyScenario: DailyScenario | null = null;
let dailyDateKey: string | null = null;
let dailyRewardEarned = 0;

/** Guided first-move tutorial on the live board (see tutorial helpers). */
let tutorialPhase: 'select' | 'target' | 'done' | null = null;
let missionsTab: 'daily' | 'weekly' | 'season' = 'daily';
let missionWeeklySnapshotAtStart = new Map<string, number>();
/** Comeback reward granted at boot, shown once on the menu card. */
let pendingComeback: { amount: number; days: number } | null = null;

/** Direct on-board joker targeting (tap joker → tap peg/hole). */
interface PendingJokerTarget {
  joker: Joker;
  phase: 'peg' | 'hole';
  peg: Tile | null;
}
let pendingJokerTarget: PendingJokerTarget | null = null;

const JOKER_SEEN_KEY = 'solo-test-joker-seen-v1';

function seenJokerTypes(): Set<string> {
  try {
    const raw = localStorage.getItem(JOKER_SEEN_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return new Set(Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : []);
  } catch {
    return new Set();
  }
}

function hasSeenJoker(type: Joker['type']): boolean {
  return seenJokerTypes().has(type);
}

function markJokerSeen(type: Joker['type']): void {
  try {
    const seen = seenJokerTypes();
    seen.add(type);
    localStorage.setItem(JOKER_SEEN_KEY, JSON.stringify([...seen]));
  } catch {
    // A lost seen-flag only re-shows the one-time guide; never break play.
  }
}

function clearPendingJokerTarget(): void {
  pendingJokerTarget = null;
}

function cancelJokerTargeting(): void {
  if (!pendingJokerTarget) return;
  pendingJokerTarget = null;
  if (selectedTile) {
    selectedTile.isSelected = false;
    selectedTile = null;
  }
  drawBoard();
  setStatus(t('scene.jokerTarget.cancelled'), 0xffffff, 1600);
}

function jokerTargetHintKey(joker: Joker, phase: 'peg' | 'hole'): string {
  if (phase === 'hole') {
    return joker.type === 'portal' ? 'scene.jokerTarget.portalHole' : 'scene.jokerTarget.magnetHole';
  }
  return `scene.jokerTarget.${joker.type}Peg`;
}
/** Daily mission progress when the current run started (finish-toast diff). */
let missionSnapshotAtStart = new Map<string, number>();

function missionOptions(): { chaosUnlocked: boolean } {
  return { chaosUnlocked: progressStore.unlockedChapter >= 13 };
}

interface SceneEffect {
  display: PIXI.Container;
  born: number;
  life: number;
  update: (t: number) => void;
}
const effects: SceneEffect[] = [];
/** Destination cells whose final peg sprite is held back until its flight lands. */
const inFlightPegCells = new Map<string, number>();
/** Last chaos/joker animation played, exposed in debug output for checks. */
let lastEffectAnimation: string | null = null;

interface AmbientParticle {
  sprite: PIXI.Sprite;
  x: number;
  y: number;
  speed: number;
  drift: number;
  phase: number;
  baseAlpha: number;
}
const ambientParticles: AmbientParticle[] = [];

interface PulseSprite {
  sprite: PIXI.Container;
  baseScale: number;
  baseAlpha: number;
  phase: number;
}
const pulseSprites: PulseSprite[] = [];

function keyOf(position: { x: number; y: number }): string {
  return `${position.x}:${position.y}`;
}


export async function initGame(container: HTMLElement): Promise<void> {
  document.title = t('scene.documentTitle');
  await adProvider.init();
  const duelRequested = initDuelFromLocation();

  currentChapter = progressStore.currentChapter;
  resumeChapter = currentChapter;
  menuMode = true;
  currentOverlay = 'menu';

  const canvasHost = document.getElementById('game-canvas') || container;
  app = new PIXI.Application();
  await app.init({
    resizeTo: window,
    backgroundColor: 0x0d1124,
    antialias: true,
    resolution: Math.min(window.devicePixelRatio || 1, 2),
    autoDensity: true,
  });

  canvasHost.appendChild(app.canvas);
  app.canvas.style.display = 'block';
  app.canvas.style.touchAction = 'none';
  app.canvas.tabIndex = 0;
  app.canvas.setAttribute('role', 'application');
  app.canvas.setAttribute('aria-label', t('scene.boardAriaLabel'));
  app.canvas.addEventListener('contextmenu', event => event.preventDefault());

  backdrop = new PIXI.Sprite(visuals.backdrop);
  app.stage.addChild(backdrop);

  ambient = new PIXI.Container();
  app.stage.addChild(ambient);

  boardLayer = new PIXI.Container();
  app.stage.addChild(boardLayer);

  effectLayer = new PIXI.Container();
  app.stage.addChild(effectLayer);

  hudRoot = new PIXI.Container();
  app.stage.addChild(hudRoot);

  overlayLayer = new PIXI.Container();
  app.stage.addChild(overlayLayer);

  setupUI();
  readSafeInsets();
  startLevel(currentChapter);
  applyLayout();
  if (duelRequested) openOverlay('daily');
  addEventListeners();

  app.ticker.add(onTick);

  // Pixi measures canvas texts once with whatever font is available and
  // caches the metrics by text+style — Orbitron/Roboto arrive asynchronously
  // from Google Fonts, so fallback-font measurements would keep slicing
  // glyphs after the real font lands. style.update() bumps the style tick,
  // which busts both the measurement cache and the texture cache without
  // changing any visual property. Kick the loads explicitly; 'loadingdone'
  // also covers fonts triggered later by DOM CSS.
  const bumpTextTextures = (): void => {
    if (!app) return;
    const bump = (root: PIXI.Container): void => {
      for (const child of root.children) {
        if (child instanceof PIXI.Text) child.style.update();
        bump(child as PIXI.Container);
      }
    };
    bump(app.stage);
    renderOverlay();
  };
  if (typeof document.fonts?.load === 'function') {
    document.fonts.addEventListener('loadingdone', bumpTextTextures);
    void Promise.allSettled([
      document.fonts.load('400 16px Orbitron'),
      document.fonts.load('700 16px Orbitron'),
      document.fonts.load('italic 700 16px Orbitron'),
      document.fonts.load('300 12px Roboto'),
      document.fonts.load('400 12px Roboto'),
      document.fonts.load('700 12px Roboto'),
      document.fonts.load('italic 400 12px Roboto'),
    ]).then(bumpTextTextures);
  }

  // Lay out from the renderer's resize event, not window resize: with
  // resizeTo the plugin applies the new size on the next animation frame, so
  // a window listener still reads the old app.screen. Also re-sync the
  // backing-store resolution here — the init-time value goes stale when the
  // window moves between monitors with different devicePixelRatio.
  app.renderer.on('resize', (w, h) => {
    const desired = Math.min(window.devicePixelRatio || 1, 2);
    if (Math.abs(app.renderer.resolution - desired) > 0.001) {
      app.renderer.resize(w, h, desired); // re-emits resize; handler re-runs
      return;
    }
    scheduleLayout();
  });
  // visualViewport changes (mobile URL bar, keyboard) may not fire a window
  // resize the plugin listens to; queueResize coalesces repeats per frame.
  window.visualViewport?.addEventListener('resize', () => app.queueResize());
  window.visualViewport?.addEventListener('scroll', () => app.queueResize());

  // Comeback reward: returning after 2+ days pays a small coin bonus once.
  const visit = dailyStore.registerVisit();
  if (visit.comebackCoins > 0) {
    economyStore.addCoins(visit.comebackCoins);
    statsStore.bump('coinsEarned', visit.comebackCoins);
    pendingComeback = { amount: visit.comebackCoins, days: visit.gapDays };
    analyticsQueue.track('comeback_reward', { days: visit.gapDays, amount: visit.comebackCoins });
    renderOverlay();
    refreshHud();
  }

  // Reschedule evening daily reminders (native only; no-op on the web).
  void syncDailyReminder(dailyPlayedToday());

  // Cloud sync: pull newer remote state (reloads when applied), push on hide.
  void initCloudSync();

  maybePromptName();
}

function readSafeInsets(): void {
  const probe = document.getElementById('safe-area-probe') ?? document.createElement('div');
  if (!probe.id) {
    probe.id = 'safe-area-probe';
    probe.style.position = 'fixed';
    probe.style.inset = '0';
    probe.style.pointerEvents = 'none';
    probe.style.visibility = 'hidden';
    probe.style.paddingTop = 'env(safe-area-inset-top, 0px)';
    probe.style.paddingRight = 'env(safe-area-inset-right, 0px)';
    probe.style.paddingBottom = 'env(safe-area-inset-bottom, 0px)';
    probe.style.paddingLeft = 'env(safe-area-inset-left, 0px)';
    document.body.appendChild(probe);
  }
  const style = getComputedStyle(probe);
  const px = (value: string) => Math.max(0, Number.parseFloat(value) || 0);
  // Capacitor on Android edge-to-edge (API 35+) exposes the insets as CSS
  // custom properties on :root; env(safe-area-inset-*) alone reads 0 in the
  // WebView, which would hide the status/gesture bars under the HUD.
  const rootStyle = getComputedStyle(document.documentElement);
  const capVar = (name: string) => Math.max(0, Number.parseFloat(rootStyle.getPropertyValue(name)) || 0);
  safeInsets = {
    top: Math.max(px(style.paddingTop), capVar('--safe-area-inset-top')),
    right: Math.max(px(style.paddingRight), capVar('--safe-area-inset-right')),
    bottom: Math.max(px(style.paddingBottom), capVar('--safe-area-inset-bottom')),
    left: Math.max(px(style.paddingLeft), capVar('--safe-area-inset-left')),
  };
}

/** Coalesce bursts of resize events (orientation, URL bar, monitor moves)
 *  into a single layout pass per animation frame. */
function scheduleLayout(): void {
  if (layoutRafId !== 0) return;
  layoutRafId = window.requestAnimationFrame(() => {
    layoutRafId = 0;
    applyLayout();
  });
}

function applyLayout(force = false): void {
  if (!app || !board) return;
  readSafeInsets();
  const signature = [
    app.screen.width,
    app.screen.height,
    app.renderer.resolution,
    Math.round(safeInsets.top),
    Math.round(safeInsets.right),
    Math.round(safeInsets.bottom),
    Math.round(safeInsets.left),
  ].join('|');
  if (!force && signature === lastLayoutSignature) {
    // Nothing measurable changed (e.g. visualViewport scroll): a full pass
    // would destroy and rebuild the board, backdrop particles and the whole
    // overlay tree for no visual difference. Explicit callers (level launch,
    // language switch, resizeGame) pass force to bypass this.
    refreshHud();
    applyModeVisibility();
    return;
  }
  lastLayoutSignature = signature;
  drawBackdrop();
  drawBoard();
  layoutUI();
  refreshHud();
  applyModeVisibility();
  renderOverlay();
}

function applyModeVisibility(): void {
  if (boardLayer) boardLayer.visible = !menuMode;
  if (hudRoot) hudRoot.visible = !menuMode;
}

function setupUI(): void {
  topBar = new PIXI.Graphics();
  hudRoot.addChild(topBar);

  chapterText = makeText(t('scene.hud.chapterLine', { current: 1, total: TOTAL_CHAPTERS }), {
    fontFamily: 'Orbitron, Arial',
    fontSize: 16,
    fill: 0xffd166,
    fontWeight: 'bold',
    letterSpacing: 0.6,
    dropShadow: { color: 0x000000, alpha: 0.65, blur: 6, distance: 2, angle: Math.PI / 2 },
  });
  hudRoot.addChild(chapterText);

  seasonText = makeText(t('scene.hud.seasonLine', { name: getSeasonName('s1') }), { fontSize: 12, fill: 0xd6def2 });
  hudRoot.addChild(seasonText);

  sloganText = makeText('', {
    fontSize: 11,
    fill: 0xaeb8d0,
    fontStyle: 'italic',
    wordWrap: true,
    wordWrapWidth: 260,
  });
  hudRoot.addChild(sloganText);

  infoText = makeText('', {
    fontFamily: 'Orbitron, Arial',
    fontSize: 14,
    fill: 0x7ef9e4,
    dropShadow: { color: 0x000000, alpha: 0.6, blur: 5, distance: 2, angle: Math.PI / 2 },
  });
  infoText.anchor.set(1, 0);
  hudRoot.addChild(infoText);

  coinText = makeText('🪙 0', {
    fontFamily: 'Orbitron, Arial',
    fontSize: 14,
    fill: 0xffd166,
    dropShadow: { color: 0x000000, alpha: 0.6, blur: 5, distance: 2, angle: Math.PI / 2 },
  });
  coinText.anchor.set(1, 0);
  hudRoot.addChild(coinText);

  starsText = makeText(formatStars(0), { fontSize: 13, fill: 0xffd166 });
  starsText.anchor.set(0, 0);
  hudRoot.addChild(starsText);

  // Compact portrait HUDs hide the stars line; the pass target gets its own
  // line there so the player always sees what they are playing for.
  targetText = makeText('', {
    fontSize: 11,
    fill: 0x9fe8ff,
    fontWeight: 'bold',
  });
  targetText.anchor.set(0, 0);
  hudRoot.addChild(targetText);

  statusText = makeText(t('scene.status.initialHint'), {
    fontSize: 14,
    fill: 0xffffff,
    align: 'center',
    wordWrap: true,
    wordWrapWidth: 400,
    dropShadow: { color: 0x000000, alpha: 0.7, blur: 5, distance: 2, angle: Math.PI / 2 },
  });
  statusText.anchor.set(0.5, 1);
  hudRoot.addChild(statusText);

  menuButton = new UIButton('🏠', openMenu, { width: 34, height: 30, fontSize: 15 });
  scenarioButton = new UIButton('📅', () => openOverlay('daily'), { width: 34, height: 30, fontSize: 15 });
  mapButton = new UIButton('🗺️', () => openOverlay('map'), { width: 34, height: 30, fontSize: 15 });
  shopButton = new UIButton('🛒', () => openOverlay('shop'), { width: 34, height: 30, fontSize: 15 });
  undoButton = new UIButton('↶', undoMove, { width: 34, height: 30, fontSize: 16 });
  restartButton = new UIButton('↻', restartLevel, { width: 34, height: 30, fontSize: 16 });
  hintButton = new UIButton('💡', useHint, { width: 34, height: 30, fontSize: 16, fill: 0x2c2a1c, stroke: 0xffd166 });
  solutionButton = new UIButton('👁', () => startSolutionPlayback(false), { width: 34, height: 30, fontSize: 15, fill: 0x1c2a1c, stroke: 0x7ef9e4 });
  hudRoot.addChild(menuButton, scenarioButton, mapButton, shopButton, undoButton, restartButton, hintButton, solutionButton);

  jokerContainer = new PIXI.Container();
  hudRoot.addChild(jokerContainer);

  adButton = new UIButton(
    t('scene.hud.adButton'),
    onWatchAdForJoker,
    { width: 110, height: 34, fontSize: 12, fill: 0x1b2a4a, stroke: 0x4a6fa5 }
  );
  hudRoot.addChild(adButton);

  tutorialLayer = new PIXI.Container();
  hudRoot.addChild(tutorialLayer);

  keyboardCursorSprite = new PIXI.Sprite(visuals.ring);
  keyboardCursorSprite.anchor.set(0.5);
  keyboardCursorSprite.tint = 0xffd166;
  keyboardCursorSprite.alpha = 0.9;
  keyboardCursorSprite.blendMode = 'add';
  keyboardCursorSprite.visible = false;
  hudRoot.addChild(keyboardCursorSprite);

  countdownLayer = new PIXI.Container();
  countdownLayer.visible = false;
  hudRoot.addChild(countdownLayer);

  countdownPanel = new PIXI.Graphics();
  countdownLayer.addChild(countdownPanel);

  countdownTitle = makeText(t('scene.countdown.ready'), {
    fontFamily: 'Orbitron, Arial',
    fontSize: 13,
    fill: 0xffd166,
    fontWeight: 'bold',
    letterSpacing: 2,
    dropShadow: { color: 0x000000, alpha: 0.7, blur: 6, distance: 2, angle: Math.PI / 2 },
  });
  countdownTitle.anchor.set(0.5, 0);
  countdownLayer.addChild(countdownTitle);

  countdownNumber = makeText('3', {
    fontFamily: 'Orbitron, Arial',
    fontSize: 64,
    fill: 0x7ef9e4,
    fontWeight: 'bold',
    dropShadow: { color: 0x000000, alpha: 0.8, blur: 10, distance: 3, angle: Math.PI / 2 },
  });
  countdownNumber.anchor.set(0.5);
  countdownLayer.addChild(countdownNumber);

  countdownSlogan = makeText('', {
    fontSize: 16,
    fontWeight: 'bold',
    fill: 0xfff0b3,
    fontStyle: 'italic',
    align: 'center',
    wordWrap: true,
    wordWrapWidth: 280,
    lineHeight: 22,
    letterSpacing: 0.3,
    dropShadow: { color: 0x000000, alpha: 0.85, blur: 6, distance: 2, angle: Math.PI / 2 },
  });
  countdownSlogan.anchor.set(0.5, 1);
  countdownLayer.addChild(countdownSlogan);
}

function isCompact(): boolean {
  return app.screen.width < 720 || app.screen.height < 520;
}

function getMetrics(): BoardMetrics {
  const compact = isCompact();
  const short = app.screen.height < 520;
  const gap = short ? 3 : compact ? 4 : 6;
  const top = safeInsets.top + (short ? 64 : compact ? 122 : 96);
  const bottom = safeInsets.bottom + (short ? 104 : compact ? 112 : 96);
  const contentWidth = app.screen.width - safeInsets.left - safeInsets.right;
  const usableWidth = contentWidth - 48;
  const minTile = short && app.screen.height < 360 ? 18 : MIN_TILE;
  const byWidth = (usableWidth - gap * (board.width - 1)) / board.width;
  const byHeight =
    (app.screen.height - top - bottom - gap * (board.height - 1)) / board.height;
  let tileSize = Math.max(minTile, Math.min(MAX_TILE, Math.floor(Math.min(byWidth, byHeight))));

  // The circular season needs a little extra room for the rounded cell rims.
  // Fit the full disc (cell centers + cell radius + padding) instead of just
  // the 9x9 bounding square so the outer pegs never leave the round panel.
  if (currentBoardShape() === 'round') {
    const centerGridX = (board.width - 1) / 2;
    const centerGridY = (board.height - 1) / 2;
    let maxUnits = 0;
    for (const tile of board.tiles) {
      maxUnits = Math.max(
        maxUnits,
        Math.hypot(tile.position.x - centerGridX, tile.position.y - centerGridY)
      );
    }
    if (maxUnits > 0) {
      const available = Math.min(contentWidth, app.screen.height - top - bottom) - 8;
      const half = Math.max(56, available / 2);
      const fitted = Math.floor(
        (half - maxUnits * gap - 6) / (maxUnits + 0.46 + 0.22)
      );
      tileSize = Math.max(minTile, Math.min(tileSize, fitted));
    }
  }

  const step = tileSize + gap;
  const boardWidth = board.width * step - gap;
  const boardHeight = board.height * step - gap;
  const startX = safeInsets.left + (contentWidth - boardWidth) / 2;
  const availableTop = top;
  const availableBottom = app.screen.height - bottom;
  const startY = availableTop + Math.max(0, (availableBottom - availableTop - boardHeight) / 2);

  return { compact, short, gap, tileSize, step, boardWidth, boardHeight, startX, startY };
}

function currentBoardShape(): BoardShape {
  if (dailyMode) return 'classic';
  const season = SEASONS[getSeasonKey(currentChapter)];
  return season?.boardShape ?? 'classic';
}

function drawBackdrop(): void {
  if (!app || !backdrop) return;
  const w = app.screen.width;
  const h = app.screen.height;
  // Cover-fit the square backdrop texture (uniform scale + center crop)
  // instead of stretching it to the screen, which smeared the stars into
  // ellipses and upscaled unevenly per axis on wide screens.
  backdrop.anchor.set(0.5);
  const cover = Math.max(w, h);
  backdrop.width = cover;
  backdrop.height = cover;
  backdrop.position.set(w / 2, h / 2);

  clearContainer(ambient);
  ambientParticles.length = 0;

  const count = Math.max(16, Math.min(44, Math.round((w * h) / 24000)));
  let seed = 424242;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };

  for (let i = 0; i < count; i++) {
    const sprite = new PIXI.Sprite(visuals.spark);
    sprite.anchor.set(0.5);
    sprite.tint = i % 7 === 0 ? 0xffd166 : i % 5 === 0 ? 0x7ef9e4 : 0xbcd2ff;
    sprite.scale.set(0.05 + random() * 0.16);
    sprite.alpha = 0.2 + random() * 0.4;
    ambient.addChild(sprite);

    const x = random() * w;
    const y = random() * h;
    sprite.position.set(x, y);
    ambientParticles.push({
      sprite,
      x,
      y,
      speed: 4 + random() * 11,
      drift: (random() - 0.5) * 10,
      phase: random() * Math.PI * 2,
      baseAlpha: 0.16 + random() * 0.36,
    });
  }
}

function layoutUI(): void {
  const { compact, short } = getMetrics();
  const w = app.screen.width;
  const h = app.screen.height;
  const barHeight = short ? 64 : compact ? 122 : 96;
  const iconSize = compact ? 34 : 40;
  const iconGap = compact ? (app.screen.width >= 360 ? 8 : 4) : 6;
  const iconWidth = iconSize * 8 + iconGap * 7;
  const iconsRight = w - safeInsets.right - 12;
  const iconsX = iconsRight - iconWidth;
  const buttonY = safeInsets.top + barHeight - iconSize - (short ? 6 : 10);
  const textX = safeInsets.left + 12;
  const usableWidth = w - safeInsets.left - safeInsets.right - 24;

  topBar.clear();
  topBar
    .roundRect(-16, -20, w + 32, safeInsets.top + barHeight + 20, 18)
    .fill({ color: 0x070c19, alpha: 0.9 });
  topBar.rect(0, 0, w, safeInsets.top + barHeight).fill({ color: 0x0a1020, alpha: 0.35 });
  topBar.circle(w * 0.12, safeInsets.top, 210).fill({ color: 0x2a1d5c, alpha: 0.18 });
  topBar.circle(w * 0.88, safeInsets.top, 190).fill({ color: 0x0b4652, alpha: 0.14 });
  const dividerY = safeInsets.top + barHeight;
  topBar.rect(0, dividerY - 2, w, 2).fill({ color: 0x3b568c, alpha: 0.65 });
  topBar.rect(0, dividerY - 1, w, 1).fill({ color: 0x7ef9e4, alpha: 0.2 });

  chapterText.style.fontSize = compact ? 12 : 16;
  chapterText.position.set(textX, safeInsets.top + (short ? 4 : compact ? 2 : 8));

  seasonText.style.fontSize = compact ? 10 : 12;
  seasonText.position.set(textX, safeInsets.top + (short ? 18 : compact ? 16 : 26));

  infoText.anchor.set(0, 0);
  infoText.style.fontSize = compact ? 11 : 13;
  infoText.position.set(textX, safeInsets.top + (short ? 34 : compact ? 30 : 44));

  coinText.anchor.set(0, 0);
  coinText.style.fontSize = compact ? 11 : 13;
  coinText.position.set(textX, safeInsets.top + (short ? 48 : compact ? 44 : 62));

  starsText.visible = !compact;
  starsText.position.set(textX, safeInsets.top + 76);

  targetText.visible = compact && !short;
  targetText.style.fontSize = compact ? 10 : 11;
  targetText.position.set(textX, safeInsets.top + (compact && !short ? 58 : 74));

  sloganText.visible = !short && !compact && w > 820;
  sloganText.position.set(safeInsets.left + 300, safeInsets.top + 10);
  sloganText.style.wordWrapWidth = Math.max(160, iconsX - safeInsets.left - 312);

  const icons = [menuButton, hintButton, undoButton, restartButton, mapButton, shopButton, scenarioButton, solutionButton];
  icons.forEach((button, index) => {
    button.setSize(iconSize, iconSize);
    button.position.set(iconsX + index * (iconSize + iconGap), buttonY);
  });

  statusText.style.fontSize = compact ? 12 : 14;
  statusText.style.wordWrapWidth = usableWidth;
  statusText.position.set(w / 2, h - safeInsets.bottom - (short ? 72 : compact ? 72 : 52));

  const rowY = h - safeInsets.bottom - (short ? 34 : 44);
  if (compact) {
    jokerContainer.position.set(textX, rowY);
  } else {
    jokerContainer.position.set(w - safeInsets.right - 186, safeInsets.top + 112);
  }

  const adWidth = compact ? (w >= 360 ? 92 : 48) : 158;
  const adHeight = compact ? 32 : 34;
  adButton.setSize(adWidth, adHeight);
  adButton.setLabel(compact ? '🎬' : t('scene.hud.adButtonWide'));
  adButton.position.set(w - safeInsets.right - adWidth - 12, rowY);

  layoutCountdown(compact, short);
  layoutTutorialPanel();

  rebuildJokerUI();
  showKeyboardCursor();
}

function layoutCountdown(compact: boolean, short: boolean): void {
  const w = app.screen.width;
  const h = app.screen.height;
  const usableW = w - safeInsets.left - safeInsets.right;
  const panelW = Math.min(short ? 300 : compact ? 330 : 420, Math.max(220, usableW - 40));
  // Slightly taller than before so the enlarged slogan never crowds the number.
  const panelH = short ? 176 : compact ? 212 : 230;
  const halfW = panelW / 2;
  const halfH = panelH / 2;

  countdownLayer.position.set(
    safeInsets.left + usableW / 2,
    safeInsets.top + (h - safeInsets.top - safeInsets.bottom) / 2
  );

  countdownPanel.clear();
  countdownPanel
    .roundRect(-halfW + 4, -halfH + 8, panelW - 8, panelH - 8, 20)
    .fill({ color: 0x000000, alpha: 0.28 });
  countdownPanel
    .roundRect(-halfW, -halfH, panelW, panelH, 20)
    .fill({ color: 0x121b35, alpha: 0.985 })
    .stroke({ width: 1.5, color: 0x5b74b3, alpha: 0.9 });
  countdownPanel
    .roundRect(-halfW + 2, -halfH + 2, panelW - 4, panelH - 4, 18)
    .stroke({ width: 1, color: 0xaec3ff, alpha: 0.1 });
  countdownPanel
    .circle(0, -halfH + panelH * 0.48, Math.min(halfW * 0.62, halfH * 0.72))
    .fill({ color: 0x7ef9e4, alpha: 0.05 });

  // Decorative divider between the number and the slogan so the quote
  // reads as its own highlighted block instead of small footer text.
  const dividerY = -halfH + panelH * 0.6;
  countdownPanel
    .moveTo(-halfW + 26, dividerY)
    .lineTo(-16, dividerY)
    .moveTo(16, dividerY)
    .lineTo(halfW - 26, dividerY)
    .stroke({ width: 2, color: 0xffd166, alpha: 0.55 });
  countdownPanel
    .poly([0, dividerY - 5, 5, dividerY, 0, dividerY + 5, -5, dividerY])
    .fill({ color: 0xffd166, alpha: 0.9 });

  countdownTitle.position.set(0, -halfH + (short ? 14 : 18));
  countdownTitle.style.fontSize = short ? 11 : 13;

  countdownNumber.position.set(0, -halfH + panelH * 0.41);
  countdownNumber.style.fontSize = short ? 46 : compact ? 58 : 66;

  countdownSlogan.position.set(0, halfH - (short ? 12 : 18));
  countdownSlogan.style.fontSize = short ? 13 : compact ? 15 : 17;
  countdownSlogan.style.fontWeight = 'bold';
  countdownSlogan.style.lineHeight = short ? 17 : compact ? 20 : 22;
  countdownSlogan.style.wordWrapWidth = panelW - (short ? 28 : 44);
}

function rebuildJokerUI(): void {
  clearContainer(jokerContainer);
  const { compact } = getMetrics();
  const jokers = jokerDeck.getAll();

  jokers.forEach((joker, index) => {
    const owned = economyStore.getInventory(joker.type);
    const free = freeJokers.has(joker.type);
    const used = usedJokers.has(joker.type);
    const usable = !used && (free || owned > 0);
    const stateMark = used ? '✓' : free ? '★' : `×${owned}`;
    const label = compact ? joker.icon : `${joker.icon} ${joker.name} ${stateMark}`;
    const button = new UIButton(label, () => onJokerButtonTap(joker), {
      width: compact ? 34 : 170,
      height: compact ? 34 : 28,
      fontSize: compact ? 15 : 12,
      fill: usable ? 0x1c2544 : 0x241d33,
      stroke: usable ? 0x5574b8 : 0x6b5a7a,
      textColor: usable ? 0xf4f7ff : 0xa79db8,
    });
    button.position.set(compact ? index * (app.screen.width >= 372 ? 42 : 38) : 0, compact ? 0 : index * 32);
    jokerContainer.addChild(button);
  });
}

function drawBoard(): void {
  clearContainer(boardLayer);
  pulseSprites.length = 0;
  const now = performance.now();
  for (const [key, expiry] of inFlightPegCells) {
    if (expiry <= now) inFlightPegCells.delete(key);
  }
  const metrics = getMetrics();
  const { tileSize, step, startX, startY, boardWidth, boardHeight } = metrics;

  const padding = Math.max(10, Math.round(tileSize * 0.28));
  const panelRadius = Math.max(16, Math.round(padding * 1.25));
  const panel = new PIXI.Graphics();
  const roundBoard = currentBoardShape() === 'round';
  const boardCenterX = startX + boardWidth / 2;
  const boardCenterY = startY + boardHeight / 2;
  const cellPlate = tileSize - Math.max(2, Math.round(tileSize * 0.08));

  if (roundBoard) {
    // Size the circular panel from the real cell positions instead of the
    // square bounding box. This keeps every rounded cell rim inside the disc.
    let roundExtent = 0;
    for (const tile of board.tiles) {
      const cx = startX + tile.position.x * step + tileSize / 2;
      const cy = startY + tile.position.y * step + tileSize / 2;
      roundExtent = Math.max(
        roundExtent,
        Math.hypot(cx - boardCenterX, cy - boardCenterY) + cellPlate / 2
      );
    }
    const radius = roundExtent + Math.max(8, Math.round(tileSize * 0.22));
    panel
      .circle(boardCenterX, boardCenterY + 7, radius + 6)
      .fill({ color: 0x000000, alpha: 0.24 });
    panel
      .circle(boardCenterX, boardCenterY, radius)
      .fill({ color: 0x0d1630, alpha: 0.96 })
      .stroke({ width: 2, color: 0x2e4779, alpha: 0.95 });
    panel
      .circle(boardCenterX, boardCenterY, radius - 8)
      .stroke({ width: 1, color: 0x9cb7ff, alpha: 0.18 });
    panel
      .circle(boardCenterX, boardCenterY, radius - 20)
      .stroke({ width: 1, color: 0x7ef9e4, alpha: 0.16 });
    for (let i = 0; i < 24; i++) {
      if (i % 3 !== 0) continue;
      const angle = (Math.PI * 2 * i) / 24;
      const inner = radius - 5;
      const outer = radius + 1;
      panel
        .moveTo(
          boardCenterX + Math.cos(angle) * inner,
          boardCenterY + Math.sin(angle) * inner
        )
        .lineTo(
          boardCenterX + Math.cos(angle) * outer,
          boardCenterY + Math.sin(angle) * outer
        )
        .stroke({ width: 2, color: 0x6f8fd0, alpha: 0.45 });
    }
  } else {
    panel
      .roundRect(
        startX - padding - 10,
        startY - padding - 10,
        boardWidth + padding * 2 + 20,
        boardHeight + padding * 2 + 20,
        panelRadius + 8
      )
      .fill({ color: 0x000000, alpha: 0.24 });
    panel
      .roundRect(
        startX - padding,
        startY - padding,
        boardWidth + padding * 2,
        boardHeight + padding * 2,
        panelRadius
      )
      .fill({ color: 0x0d1630, alpha: 0.96 })
      .stroke({ width: 2, color: 0x2e4779, alpha: 0.95 });
    panel
      .roundRect(
        startX - padding + 4,
        startY - padding + 4,
        boardWidth + padding * 2 - 8,
        boardHeight + padding * 2 - 8,
        panelRadius - 4
      )
      .stroke({ width: 1, color: 0x9cb7ff, alpha: 0.18 });
    panel
      .roundRect(
        startX - padding + 8,
        startY - padding + 8,
        boardWidth + padding * 2 - 16,
        Math.min(54, boardHeight * 0.25),
        panelRadius - 6
      )
      .fill({ color: 0xffffff, alpha: 0.035 });

    const bracket = Math.max(14, Math.min(32, padding * 1.5));
    const bracketColor = 0x6f8fd0;
    const corners: Array<[number, number, number, number]> = [
      [startX - padding + 10, startY - padding + 10, 1, 1],
      [startX + boardWidth + padding - 10, startY - padding + 10, -1, 1],
      [startX - padding + 10, startY + boardHeight + padding - 10, 1, -1],
      [startX + boardWidth + padding - 10, startY + boardHeight + padding - 10, -1, -1],
    ];
    for (const [bx, by, sx, sy] of corners) {
      panel.moveTo(bx, by + sy * bracket).lineTo(bx, by).lineTo(bx + sx * bracket, by);
      panel.stroke({ width: 2, color: bracketColor, alpha: 0.48 });
    }
  }
  boardLayer.addChild(panel);

  // Persistent charge auras: an active shield / reverse / extra-move charge
  // is visible around the board until it is spent (not just in the HUD chip).
  const chargeColor = shieldCharges > 0 ? 0x7ef9e4 : reverseCharges > 0 ? 0xb18cff : extraMoveActive ? 0xffd166 : null;
  if (chargeColor !== null) {
    const aura = new PIXI.Sprite(visuals.ring);
    aura.anchor.set(0.5);
    aura.width = boardWidth + padding * 2.8;
    aura.height = boardHeight + padding * 2.8;
    aura.position.set(boardCenterX, boardCenterY);
    aura.tint = chargeColor;
    aura.alpha = 0.5;
    aura.blendMode = 'add';
    boardLayer.addChild(aura);
    pulseSprites.push({
      sprite: aura,
      baseScale: aura.scale.x,
      baseAlpha: 0.5,
      phase: chargeColor === 0x7ef9e4 ? 0 : chargeColor === 0xb18cff ? 1.2 : 2.4,
    });
  }

  for (const tile of board.tiles) {
    const cx = startX + tile.position.x * step + tileSize / 2;
    const cy = startY + tile.position.y * step + tileSize / 2;
    const plate = cellPlate;
    const radius = tileSize * 0.32;
    const isFrozen = Boolean(freezeAt && keyOf(freezeAt) === keyOf(tile.position));
    const isGift = Boolean(giftHole && keyOf(giftHole) === keyOf(tile.position));

    const cell = new PIXI.Container();
    cell.position.set(cx, cy);

    const hover = new PIXI.Sprite(visuals.ring);
    hover.anchor.set(0.5);
    hover.width = plate * 1.22;
    hover.height = plate * 1.22;
    hover.tint = tile.type === 'peg' ? 0xffffff : 0x7ef9e4;
    hover.alpha = 0;
    hover.visible = false;
    hover.blendMode = 'add';
    cell.addChild(hover);

    if (tile.isSelected) {
      const selection = new PIXI.Sprite(visuals.ring);
      selection.anchor.set(0.5);
      selection.width = plate * 1.2;
      selection.height = plate * 1.2;
      selection.tint = 0x5ce1d0;
      selection.alpha = 0.9;
      selection.blendMode = 'add';
      cell.addChild(selection);
      pulseSprites.push({
        sprite: selection,
        baseScale: selection.scale.x,
        baseAlpha: 0.72,
        phase: 0,
      });
    }

    if (isFrozen) {
      const ice = new PIXI.Sprite(visuals.ring);
      ice.anchor.set(0.5);
      ice.width = plate * 1.18;
      ice.height = plate * 1.18;
      ice.tint = 0x9fe8ff;
      ice.alpha = 0.9;
      ice.blendMode = 'add';
      cell.addChild(ice);
      pulseSprites.push({
        sprite: ice,
        baseScale: ice.scale.x,
        baseAlpha: 0.7,
        phase: 1.4,
      });
    }

    if (isGift) {
      const gift = new PIXI.Sprite(visuals.ring);
      gift.anchor.set(0.5);
      gift.width = plate * 1.14;
      gift.height = plate * 1.14;
      gift.tint = 0xffd166;
      gift.alpha = 0.85;
      gift.blendMode = 'add';
      cell.addChild(gift);
      pulseSprites.push({
        sprite: gift,
        baseScale: gift.scale.x,
        baseAlpha: 0.8,
        phase: 2.6,
      });
    }

    const plateSprite = new PIXI.Sprite(roundBoard ? visuals.disc : visuals.plate);
    plateSprite.anchor.set(0.5);
    plateSprite.width = plate;
    plateSprite.height = plate;
    plateSprite.tint = isFrozen ? 0xbfe9ff : 0xffffff;
    cell.addChild(plateSprite);

    let pegSprite: PIXI.Sprite | null = null;
    const pegInFlight =
      tile.type === 'peg' && (inFlightPegCells.get(keyOf(tile.position)) ?? 0) > performance.now();
    if (tile.type === 'hole' || pegInFlight) {
      const socket = new PIXI.Sprite(visuals.socket);
      socket.anchor.set(0.5);
      socket.width = radius * 2.15;
      socket.height = radius * 2.15;
      cell.addChild(socket);
    } else {
      pegSprite = new PIXI.Sprite(visuals.peg);
      pegSprite.anchor.set(0.5);
      pegSprite.width = radius * 2.08;
      pegSprite.height = radius * 2.08;
      if (isFrozen) pegSprite.tint = 0xbfe9ff;
      cell.addChild(pegSprite);
    }

    if (isFrozen || isGift) {
      const badge = makeText(isFrozen ? '🧊' : '🎁', {
        fontSize: Math.max(13, Math.round(tileSize * 0.62)),
      });
      badge.anchor.set(0.5);
      badge.position.set(plate * 0.3, -plate * 0.32);
      badge.alpha = 1;
      cell.addChild(badge);
      pulseSprites.push({
        sprite: badge,
        baseScale: 1,
        baseAlpha: 0.95,
        phase: isFrozen ? 0.8 : 2.2,
      });
    }

    const baseScale = pegSprite ? pegSprite.scale.x : 1;
    cell.hitArea = new PIXI.Rectangle(-step / 2, -step / 2, step, step);
    cell.eventMode = 'static';
    cell.cursor = 'pointer';
    cell.on('pointerover', () => {
      hover.visible = true;
      hover.alpha = tile.isSelected ? 0.4 : 0.18;
      if (pegSprite) pegSprite.scale.set(baseScale * 1.05);
    });
    cell.on('pointerout', () => {
      hover.visible = false;
      if (pegSprite) pegSprite.scale.set(baseScale);
    });

    boardLayer.addChild(cell);
  }

  if (selectedTile && selectedTile.type === 'peg') {
    const targets =
      extraMoveActive || pendingJokerTarget?.phase === 'hole'
        ? board.tiles.filter(t => t.type === 'hole')
        : board.getValidMoves().filter(m => m.from === selectedTile).map(m => m.to);
    for (const [index, targetTile] of targets.entries()) {
      const cx = startX + targetTile.position.x * step + tileSize / 2;
      const cy = startY + targetTile.position.y * step + tileSize / 2;
      const radius = tileSize * 0.32;

      const target = new PIXI.Container();
      target.position.set(cx, cy);

      const ring = new PIXI.Sprite(visuals.ring);
      ring.anchor.set(0.5);
      ring.width = radius * 2.45;
      ring.height = radius * 2.45;
      ring.tint = 0x7ef9e4;
      ring.alpha = 0.92;
      ring.blendMode = 'add';
      target.addChild(ring);

      const core = new PIXI.Sprite(visuals.glow);
      core.anchor.set(0.5);
      core.width = radius * 1.15;
      core.height = radius * 1.15;
      core.tint = 0x7ef9e4;
      core.alpha = 0.75;
      target.addChild(core);

      pulseSprites.push({
        sprite: target,
        baseScale: 1,
        baseAlpha: 0.8,
        phase: index * 0.65,
      });
      boardLayer.addChild(target);
    }
  }

  // Tutorial gold rings: movable sources in step 1, valid holes in step 2.
  if (tutorialPhase === 'select' || tutorialPhase === 'target') {
    const tutorialTiles =
      tutorialPhase === 'select'
        ? tutorialMovablePegs()
        : [...new Set(board.getValidMoves().filter(m => m.from === selectedTile).map(m => m.to))];
    for (const [index, tutorialTile] of tutorialTiles.entries()) {
      const cx = startX + tutorialTile.position.x * step + tileSize / 2;
      const cy = startY + tutorialTile.position.y * step + tileSize / 2;
      const ring = new PIXI.Sprite(visuals.ring);
      ring.anchor.set(0.5);
      ring.width = tileSize * 1.18;
      ring.height = tileSize * 1.18;
      ring.tint = 0xffd166;
      ring.alpha = 0.95;
      ring.blendMode = 'add';
      ring.position.set(cx, cy);
      pulseSprites.push({ sprite: ring, baseScale: 1, baseAlpha: 0.85, phase: index * 0.55 });
      boardLayer.addChild(ring);
    }
  }

  // Joker targeting rings: valid pegs glow gold while aiming.
  if (pendingJokerTarget?.phase === 'peg') {
    const { joker } = pendingJokerTarget;
    const aimPegs =
      joker.type === 'combo'
        ? [...new Set(board.getValidMoves().map(m => m.from))]
        : board.tiles.filter(t => t.type === 'peg');
    for (const [index, aimPeg] of aimPegs.entries()) {
      const cx = startX + aimPeg.position.x * step + tileSize / 2;
      const cy = startY + aimPeg.position.y * step + tileSize / 2;
      const ring = new PIXI.Sprite(visuals.ring);
      ring.anchor.set(0.5);
      ring.width = tileSize * 1.18;
      ring.height = tileSize * 1.18;
      ring.tint = 0xffd166;
      ring.alpha = 0.9;
      ring.blendMode = 'add';
      ring.position.set(cx, cy);
      pulseSprites.push({ sprite: ring, baseScale: 1, baseAlpha: 0.8, phase: index * 0.3 });
      boardLayer.addChild(ring);
    }
  }
}

function timerLabel(): string {
  const time = timeLeft !== null ? ` ⏱ ${Math.ceil(timeLeft)}s` : '';
  const target = currentConfig ? t('scene.hud.targetInline', { limit: currentConfig.passLimit }) : '';
  return t('scene.hud.pegsLine', { pegs: board.getRemainingPegs(), target, time });
}

function hudTextMaxWidth(): number {
  const compact = isCompact();
  const short = app.screen.height < 520;
  // Compact portrait phones lay the icon row below the texts on its own
  // band, so the text lines own the full width.
  if (compact && !short) {
    return Math.max(120, app.screen.width - safeInsets.right - safeInsets.left - 24);
  }
  const iconSize = compact ? 34 : 40;
  const iconGap = compact ? (app.screen.width >= 360 ? 8 : 4) : 6;
  const iconWidth = iconSize * 8 + iconGap * 7;
  return Math.max(
    88,
    app.screen.width - safeInsets.right - 12 - iconWidth - (safeInsets.left + 12) - 10
  );
}

function fitLabel(textObject: PIXI.Text, maxWidth: number): void {
  const original = textObject.text;
  if (textObject.width <= maxWidth || original.length <= 1) return;
  let low = 1;
  let high = original.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    textObject.text = `${original.slice(0, mid)}…`;
    if (textObject.width <= maxWidth) low = mid;
    else high = mid - 1;
  }
  textObject.text = `${original.slice(0, Math.max(1, low))}…`;
}

function currentScoreBreakdown(passed = false): ScoreBreakdown {
  return computeScore({
    captures: runCaptures,
    comboBonus: runComboBonus,
    chaosSurvived: chaosSurvivedCount,
    chaosBlocked: chaosBlockedCount,
    chaosReversed: chaosReversedCount,
    undoCount,
    jokersUsed: usedJokers.size,
    remainingPegs: board ? board.getRemainingPegs() : startingPegs,
    passLimit: currentConfig?.passLimit ?? 5,
    timeLeft,
    passed,
  });
}

function resetRunScore(): void {
  startingPegs = board ? board.getRemainingPegs() : 0;
  runCaptures = 0;
  runComboBonus = 0;
  comboStreak = 0;
  bestComboStreak = 0;
  chaosSurvivedCount = 0;
  chaosBlockedCount = 0;
  chaosReversedCount = 0;
  undoCount = 0;
  runMoveLog = [];
  runUndoneMoves = [];
  runForceMoveUsed = false;
  runSolutionTouched = false;
}

function evaluateAchievementsNow(): void {
  const newly = achievementsStore.evaluate(statsStore.snapshot(), {
    totalStars: progressStore.totalStars(),
    totalBestScore: progressStore.totalBestScore(),
    playerLevel: progressStore.playerLevel,
    dailyStreak: dailyStore.streak,
    dailyWins: statsStore.snapshot().dailyWins,
  });
  for (const definition of newly) {
    analyticsQueue.track('achievement_unlocked', { id: definition.id });
  }
  if (newly.length > 0 && !menuMode && currentOverlay === 'none' && !isCountdownActive()) {
    const first = newly[0];
    showToast(
      t('scene.toast.achievementUnlocked', {
        icon: first.icon,
        name: t(first.nameKey),
        more: newly.length > 1 ? t('scene.toast.achievementMore', { n: newly.length - 1 }) : '',
      }),
      0xffd166
    );
  }
}

/** Toast when this run completed a mission (weekly first, then daily). */
function showMissionCompletionToast(): void {
  const weekly = missionsStore.newlyCompletable('weekly', missionWeeklySnapshotAtStart, missionOptions());
  if (weekly.length > 0) {
    showToast(t('scene.toast.weeklyMissionDone', { icon: weekly[0].icon, title: t(weekly[0].titleKey) }), 0xffd166);
    analyticsQueue.track('mission_completed', { id: weekly[0].id, period: 'weekly' });
    return;
  }
  const newly = missionsStore.newlyCompletable('daily', missionSnapshotAtStart, missionOptions());
  if (newly.length === 0) return;
  const first = newly[0];
  showToast(t('scene.toast.missionDone', { icon: first.icon, title: t(first.titleKey) }), 0xffd166);
  analyticsQueue.track('mission_completed', { id: first.id, period: 'daily' });
}

function claimMission(def: MissionDef): void {
  const reward = missionsStore.claim(def.period, def);
  if (reward <= 0) return;
  economyStore.addCoins(reward);
  statsStore.bump('coinsEarned', reward);
  analyticsQueue.track('mission_claimed', { id: def.id, period: def.period, reward });
  markLocalDataChanged();
  sfx.joker();
  refreshHud();
  renderOverlay();
}

function claimMissionChest(period: MissionPeriod): void {
  const reward = missionsStore.claimChest(period, missionOptions());
  if (reward <= 0) return;
  economyStore.addCoins(reward);
  statsStore.bump('coinsEarned', reward);
  analyticsQueue.track('mission_chest_claimed', { period, reward });
  markLocalDataChanged();
  sfx.joker();
  refreshHud();
  renderOverlay();
}

function claimSeasonTier(tier: number): void {
  const reward = missionsStore.claimSeasonTier(tier, progressStore.totalStars());
  if (!reward) return;
  economyStore.addCoins(reward.coins);
  statsStore.bump('coinsEarned', reward.coins);
  if (reward.joker) economyStore.addJoker(reward.joker, 1);
  analyticsQueue.track('season_tier_claimed', { tier, coins: reward.coins, joker: reward.joker ?? null });
  markLocalDataChanged();
  sfx.joker();
  syncInventoryToDeck();
  refreshHud();
  renderOverlay();
}

let settingsResetArmed = false;
let cloudDeleteArmed = false;

function refreshHud(): void {
  const liveScore = currentScoreBreakdown(false).total;
  coinText.text = `🪙 ${economyStore.coins}   ⭐ ${formatPoints(liveScore)}${
    comboStreak >= 3 ? ` 🔥x${comboStreak}` : ''
  }`;

  if (dailyMode && dailyScenario) {
    const record = dailyDateKey ? dailyStore.getRecord(dailyDateKey) : null;
    chapterText.text = `📅 ${scenarioName(dailyScenario)}`;
    seasonText.text = t('scene.hud.dailyScenarioLine', { date: dailyDateKey ?? localDateKey() });
    sloganText.text = scenarioTagline(dailyScenario);
    starsText.text = t('scene.hud.dailyTodayLine', {
      stars: formatStars(record?.stars ?? 0),
      score: formatPoints(record?.score ?? 0),
      limit: dailyScenario.passLimit,
    });
    if (statusPinnedUntil <= performance.now() && currentOverlay === 'none' && !isCountdownActive()) {
      setStatus(`📅 ${scenarioTagline(dailyScenario)}`, dailyScenario.accent, 900);
    }
  } else {
    chapterText.text = t('scene.hud.chapterLine', { current: currentChapter, total: TOTAL_CHAPTERS });
    const record = progressStore.getRecord(currentChapter);
    starsText.text = t('scene.hud.recordLine', {
      stars: formatStars(record?.stars ?? 0),
      score: formatPoints(record?.bestScore ?? 0),
      limit: currentConfig.passLimit,
    });

    const season = SEASONS[getSeasonKey(currentChapter)];
    if (season) {
      seasonText.text = t('scene.hud.seasonLine', { name: getSeasonName(season.key) });
      sloganText.text = `"${getChapterSlogan(currentChapter)}"`;
    }
  }

  const effects: string[] = [];
  if (shieldCharges > 0) effects.push(t('scene.hud.effectShield'));
  if (reverseCharges > 0) effects.push(t('scene.hud.effectReverse'));
  if (extraMoveActive) effects.push(t('scene.hud.effectExtraMove'));
  if (freezeAt) effects.push(t('scene.hud.effectFrozenPeg'));
  if (giftHole) effects.push(t('scene.hud.effectGiftHole'));
  infoText.text =
    effects.length > 0 ? `${effects.join(' ')} · ${timerLabel()}` : timerLabel();

  targetText.text = isCompact()
    ? t('scene.hud.targetCompact', { limit: currentConfig?.passLimit ?? 5 })
    : t('scene.hud.targetWide', { limit: currentConfig?.passLimit ?? 5 });

  const maxWidth = hudTextMaxWidth();
  fitLabel(chapterText, maxWidth);
  fitLabel(seasonText, maxWidth);
  fitLabel(infoText, maxWidth);
  fitLabel(starsText, maxWidth);
  fitLabel(targetText, maxWidth);

  rebuildJokerUI();
  evaluateAchievementsNow();
}

function updateUI(): void {
  refreshHud();
  checkGameState();
}

function setStatus(msg: string, color = 0xffffff, holdMs = 1800): void {
  statusText.text = msg;
  statusText.style.fill = color;
  statusPinnedUntil = performance.now() + holdMs;
  const live = document.getElementById('a11y-status');
  if (live && live.textContent !== msg) live.textContent = msg;
}

function checkGameState(): void {
  if (levelTransitioning || menuMode || currentOverlay !== 'none') return;
  if (solutionPlaying || solutionFinished) return;

  const pegs = board.getRemainingPegs();
  const moves = board.getValidMoves().length;

  if (pegs <= 1) {
    finishLevel('cleared');
  } else if (moves === 0) {
    finishLevel('stuck');
  } else {
    scheduleDeadEndWarning();
  }
}

function syncInventoryToDeck(): void {
  const dailyAllowsJokers = !dailyMode || dailyScenario?.allowJokers !== false;
  for (const joker of jokerDeck.getAll()) {
    const usable =
      dailyAllowsJokers &&
      (economyStore.getInventory(joker.type) > 0 || freeJokers.has(joker.type));
    jokerDeck.setAvailable(joker.type, usable);
  }
}

function buildDailyConfig(scenario: DailyScenario): LevelConfig {
  const base = getLevelConfig(1);
  return {
    ...base,
    title: `${scenario.icon} ${scenarioName(scenario)}`,
    emoji: scenario.icon,
    passLimit: scenario.passLimit,
    timeLimit: scenario.timeLimit,
    chaosLevel: scenario.chaosLevel,
    chaosPool: scenario.chaosPool,
  };
}

function startCountdown(): void {
  const season = SEASONS[getSeasonKey(currentChapter)];
  countdownRemainingMs = COUNTDOWN_MS;
  countdownHideRemainingMs = 0;
  countdownShownSecond = -1;
  countdownPulse = 1;
  countdownNumber.text = '3';
  countdownNumber.scale.set(1);

  if (dailyMode && dailyScenario) {
    countdownTitle.text = `${dailyScenario.icon} ${scenarioName(dailyScenario).toLocaleUpperCase(getLocale() === 'tr' ? 'tr-TR' : 'en-US')}`;
    countdownSlogan.text = `"${scenarioTagline(dailyScenario)}"`;
    countdownNumber.style.fill = dailyScenario.accent;
    countdownTitle.style.fill = dailyScenario.accent;
    countdownSlogan.style.fill = dailyScenario.accent;
  } else {
    countdownTitle.text = season
      ? `${season.emoji} ${getSeasonName(season.key).toLocaleUpperCase(getLocale() === 'tr' ? 'tr-TR' : 'en-US')}`
      : t('scene.countdown.ready');
    countdownSlogan.text = `"${getChapterSlogan(currentChapter)}"`;
    countdownNumber.style.fill = 0x7ef9e4;
    countdownTitle.style.fill = 0xffd166;
    countdownSlogan.style.fill = 0xfff0b3;
  }

  countdownLayer.visible = true;
  layoutCountdown(isCompact(), app.screen.height < 520);
}

function isCountdownActive(): boolean {
  return countdownRemainingMs > 0;
}

function tickCountdown(deltaMS: number): void {
  if (countdownRemainingMs > 0) {
    countdownRemainingMs = Math.max(0, countdownRemainingMs - deltaMS);
    const seconds = Math.ceil(countdownRemainingMs / 1000);
    if (seconds !== countdownShownSecond && seconds > 0) {
      countdownShownSecond = seconds;
      countdownNumber.text = String(seconds);
      countdownPulse = 1;
      sfx.tick();
    }
    countdownPulse = Math.max(0, countdownPulse - deltaMS / 260);
    countdownNumber.scale.set(1 + countdownPulse * 0.22);
    countdownNumber.alpha = 0.86 + countdownPulse * 0.14;

    if (countdownRemainingMs <= 0) {
      countdownNumber.text = t('scene.countdown.go');
      countdownNumber.style.fontSize = isCompact() ? 40 : 46;
      countdownNumber.scale.set(1);
      countdownNumber.alpha = 1;
      countdownTitle.text = t('scene.countdown.started');
      countdownSlogan.text = t('scene.countdown.goodLuck');
      countdownPulse = 1.4;
      countdownHideRemainingMs = 480;
      vibrate(18);
      sfx.start();

      // The opening chaos is NOT fired here: it used to hit the instant
      // "BAŞLA!" appeared, behind the countdown panel and before the player
      // had oriented. Schedule it a few seconds later (with a warning) so
      // the board is seen first and the joke plays on a clear screen.
      if (pendingStartChaos) {
        pendingStartChaos = false;
        scheduleChaos(OPENING_CHAOS_DELAY_MS, true);
      }
    }
    return;
  }

  if (countdownHideRemainingMs > 0) {
    countdownHideRemainingMs = Math.max(0, countdownHideRemainingMs - deltaMS);
    if (countdownHideRemainingMs <= 0) {
      countdownLayer.visible = false;
    }
  }
}

function startLevel(chapter: number, options: { daily?: boolean; solution?: boolean } = {}): void {
  cancelSolutionPlayback();
  deadEndToken++;
  lastDeadEndVerdict = null;
  keyboardCursor = null;
  hideKeyboardCursor();
  adRewardInFlight = false;
  adRewardUsedThisLevel = false;
  adButton.setEnabled(true);
  const value = clampChapter(chapter);
  dailyMode = Boolean(options.daily);
  currentChapter = value;
  if (!dailyMode) resumeChapter = value;

  if (dailyMode) {
    dailyDateKey = duelDateKey ?? localDateKey();
    dailyScenario = getDailyScenario(dailyDateKey);
    currentConfig = buildDailyConfig(dailyScenario);
  } else {
    dailyDateKey = null;
    dailyScenario = null;
    currentConfig = getLevelConfig(value);
    progressStore.setCurrentChapter(value);
  }

  const game = startNewGame(value);
  board =
    dailyMode && dailyScenario && dailyDateKey
      ? createDailyClassicBoard(dailySeed(dailyDateKey, dailyScenario.id), {
          removePegs: dailyScenario.removePegs,
          mirror: dailyScenario.mirror,
        })
      : game.board;
  jokerDeck = game.jokerDeck;

  freeJokers.clear();
  usedJokers.clear();
  freezeAt = null;
  giftHole = null;
  shieldCharges = 0;
  reverseCharges = 0;
  extraMoveActive = false;
  lastLevelResult = null;
  tutorialPhase = null;
  clearPendingJokerTarget();
  if (tutorialLayer) updateTutorialPanel();
  missionSnapshotAtStart = missionsStore.dailyProgressSnapshot(missionOptions());
  missionWeeklySnapshotAtStart = missionsStore.progressSnapshot('weekly', missionOptions());
  resetRunScore();
  if (!menuMode && !options.solution) {
    statsStore.bump('gamesStarted');
    analyticsQueue.track('level_start', { chapter: value, daily: dailyMode });
  }
  dailyRewardEarned = 0;
  selectedTile = null;
  isAnimating = false;
  levelTransitioning = false;
  timeLeft = options.solution ? null : currentConfig.timeLimit;
  chaosRng = makeRng((Date.now() ^ (value * 7919)) >>> 0);
  selectedSeasonIndex = Math.floor((value - 1) / 12);
  boardPointer = null;
  dragGhost = null;
  clearEffects();

  if (menuMode || options.solution) {
    countdownRemainingMs = 0;
    countdownHideRemainingMs = 0;
    countdownLayer.visible = false;
  } else {
    startCountdown();
  }

  syncInventoryToDeck();
  drawBoard();
  refreshHud();
  if (dailyMode && dailyScenario) {
    const duelSuffix =
      duelDateKey === dailyDateKey && duelTargetScore !== null
        ? ` ⚔️ ${t('scene.status.duelTarget', { score: formatPoints(duelTargetScore) })}`
        : '';
    setStatus(`📅 ${scenarioName(dailyScenario)}: ${scenarioTagline(dailyScenario)}${duelSuffix}`, dailyScenario.accent);
  } else {
    setStatus(t('scene.status.chapterStart', { n: value, title: currentConfig.title }));
  }

  pendingChaosAt = 0;
  pendingChaosWarned = false;
  pendingChaosOpening = false;
  pendingStartChaos = !menuMode && !options.solution && currentConfig.chaosLevel >= 1;
  // Auto music follows the chapter: calm classics, busier jokes, driving
  // timed/chaotic endgame. A manual style in Settings overrides this.
  setMusicMood(
    currentConfig.timeLimit !== null || currentConfig.chaosLevel >= 2
      ? 'exciting'
      : currentConfig.chaosLevel >= 1
        ? 'balanced'
        : 'calm'
  );
  if (menuMode && currentConfig.chaosLevel >= 1) applyChaos();
  checkGameState();
  applyModeVisibility();
}

function restartLevel(): void {
  if (isAnimating) return;
  closeOverlayForce();
  startLevel(currentChapter, { daily: dailyMode });
  setStatus(dailyMode ? t('scene.status.restartDaily') : t('scene.status.restartChapter'));
}

/** Parse a friend-duel link (?duel=YYYY-MM-DD&s=<target score>) if present. */
function initDuelFromLocation(): boolean {
  try {
    const params = new URLSearchParams(window.location.search);
    const date = params.get('duel');
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
    if (date > localDateKey()) return false; // future duels are not playable yet
    duelDateKey = date;
    const score = Number(params.get('s'));
    duelTargetScore = Number.isFinite(score) && score > 0 ? Math.floor(score) : null;
    return true;
  } catch {
    return false;
  }
}

function duelShareUrl(score: number): string {
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}?duel=${duelDateKey ?? localDateKey()}&s=${Math.max(0, Math.floor(score))}`;
}

/** Has today's daily board already been played (recorded)? */
function dailyPlayedToday(): boolean {
  return dailyStore.getRecord(localDateKey()) !== null;
}

/** Stop any running solution playback and unlock the board. */
function cancelSolutionPlayback(): void {
  solutionToken++;
  if (solutionTimer !== null) {
    clearTimeout(solutionTimer);
    solutionTimer = null;
  }
  solutionPlaying = false;
  solutionFinished = false;
  solutionMoves = [];
  solutionIndex = 0;
}

/**
 * Watch the solver play: from the current position when it can still reach
 * the pass target, otherwise from a fresh board (the result-screen path).
 * Playback reuses performMove's animation but suppresses scoring, missions,
 * chaos and level-end rewards (see the solutionPlaying branch there).
 */
function startSolutionPlayback(fromScratch: boolean): void {
  if (!board || !currentConfig || isAnimating || levelTransitioning || currentOverlay !== 'none' || menuMode) return;
  if (tutorialPhase && tutorialPhase !== 'done') return;
  cancelSolutionPlayback();
  pendingChaosAt = 0;
  pendingChaosWarned = false;
  pendingChaosOpening = false;

  let result = fromScratch ? null : solveToTarget(board, currentConfig.passLimit, 1_000_000, 800);
  if (result?.status === 'budget') {
    // Out of search time: fail fast with the existing message instead of
    // restarting and searching again (which would freeze the UI twice).
    setStatus(t('scene.solution.unavailable'), 0xffaa66, 3200);
    sfx.invalid();
    return;
  }
  if (!result || !result.moves) {
    startLevel(currentChapter, { daily: dailyMode, solution: true });
    result = solveToTarget(board, currentConfig.passLimit, 1_000_000, 800);
  }
  if (!result.moves || result.moves.length === 0) {
    setStatus(t('scene.solution.unavailable'), 0xffaa66, 3200);
    sfx.invalid();
    return;
  }

  solutionPlaying = true;
  solutionFinished = false;
  solutionMoves = result.moves;
  solutionIndex = 0;
  analyticsQueue.track('solution_watched', { chapter: currentChapter, daily: dailyMode, fromScratch });
  setStatus(t('scene.solution.step', { i: 0, n: result.moves.length }), 0x9fe8ff, 100_000);
  scheduleSolutionStep(700);
}

function scheduleSolutionStep(delayMs: number): void {
  const token = solutionToken;
  if (solutionTimer !== null) clearTimeout(solutionTimer);
  solutionTimer = setTimeout(() => {
    solutionTimer = null;
    if (token !== solutionToken || !solutionPlaying) return;
    stepSolutionMove();
  }, delayMs);
}

function stepSolutionMove(): void {
  if (!solutionPlaying || !board) return;
  if (solutionIndex >= solutionMoves.length) {
    finishSolutionPlayback();
    return;
  }
  const step = solutionMoves[solutionIndex++];
  const from = board.getTileAt(step.from.x, step.from.y);
  const jump = board.getTileAt(step.jumpOver.x, step.jumpOver.y);
  const to = board.getTileAt(step.to.x, step.to.y);
  if (!from || !jump || !to || from.type !== 'peg' || jump.type !== 'peg' || to.type !== 'hole') {
    cancelSolutionPlayback();
    setStatus(t('scene.solution.failed'), 0xffaa66, 3200);
    sfx.invalid();
    return;
  }
  runSolutionTouched = true;
  performMove({ from, jumpOver: jump, to });
}

function finishSolutionPlayback(): void {
  solutionPlaying = false;
  solutionFinished = true;
  solutionMoves = [];
  solutionIndex = 0;
  setStatus(t('scene.solution.done'), 0x7cf57c, 9000);
  sfx.win();
  refreshHud();
}

/**
 * Ask the solver whether the pass target is still reachable from here and
 * warn once if it is not. Deferred off the frame and budget-capped: a
 * `budget` verdict stays silent instead of stalling the UI.
 */
function scheduleDeadEndWarning(): void {
  if (!board || !currentConfig || menuMode || solutionPlaying || solutionFinished) return;
  if (currentOverlay !== 'none' || levelTransitioning) return;
  if (board.getRemainingPegs() <= currentConfig.passLimit) {
    lastDeadEndVerdict = 'won';
    return;
  }
  const snapshot = board.serialize();
  lastDeadEndVerdict = deadEndCache.get(snapshot) ?? null;
  const token = ++deadEndToken;
  window.setTimeout(() => {
    if (token !== deadEndToken || !board || !currentConfig) return;
    if (board.serialize() !== snapshot) return;
    if (solutionPlaying || solutionFinished || menuMode || currentOverlay !== 'none') return;
    let verdict = deadEndCache.get(snapshot);
    if (!verdict) {
      const result = solveToTarget(board, currentConfig.passLimit, 120_000, 120);
      verdict = result.status === 'solved' ? 'won' : result.status === 'unsolvable' ? 'lost' : 'unknown';
      if (deadEndCache.size > 300) deadEndCache.clear();
      deadEndCache.set(snapshot, verdict);
    }
    lastDeadEndVerdict = verdict;
    if (verdict === 'lost' && deadEndWarnedFor !== snapshot) {
      deadEndWarnedFor = snapshot;
      setStatus(t('scene.solution.deadEnd'), 0xff9a76, 4500);
      vibrate(25);
    }
  }, 0);
}

/** Keyboard cursor: starts at the board-centre cell, snapped to real cells. */
function ensureKeyboardCursor(): Position | null {
  if (!board) return null;
  if (keyboardCursor && board.getTileAt(keyboardCursor.x, keyboardCursor.y)) {
    return keyboardCursor;
  }
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const tile of board.tiles) {
    minX = Math.min(minX, tile.position.x);
    maxX = Math.max(maxX, tile.position.x);
    minY = Math.min(minY, tile.position.y);
    maxY = Math.max(maxY, tile.position.y);
  }
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  let best: Tile | null = null;
  let bestDist = Infinity;
  for (const tile of board.tiles) {
    const dist = Math.hypot(tile.position.x - cx, tile.position.y - cy);
    if (dist < bestDist) {
      bestDist = dist;
      best = tile;
    }
  }
  keyboardCursor = best ? { ...best.position } : null;
  return keyboardCursor;
}

function moveKeyboardCursor(dx: number, dy: number): void {
  if (!board) return;
  const cur = ensureKeyboardCursor();
  if (!cur) return;
  keyboardCursorVisible = true;
  let best: Tile | null = null;
  let bestScore = Infinity;
  for (const tile of board.tiles) {
    const ox = tile.position.x - cur.x;
    const oy = tile.position.y - cur.y;
    if (dx !== 0 && Math.sign(ox) !== dx) continue;
    if (dy !== 0 && Math.sign(oy) !== dy) continue;
    if (ox === 0 && oy === 0) continue;
    const primary = dx !== 0 ? Math.abs(ox) : Math.abs(oy);
    const secondary = dx !== 0 ? Math.abs(oy) : Math.abs(ox);
    const score = primary * 10 + secondary * 3;
    if (score < bestScore) {
      bestScore = score;
      best = tile;
    }
  }
  if (best) keyboardCursor = { ...best.position };
  showKeyboardCursor();
}

function showKeyboardCursor(): void {
  if (!keyboardCursorSprite || !keyboardCursor || !board) return;
  const { startX, startY, step, tileSize } = getMetrics();
  keyboardCursorSprite.position.set(
    startX + keyboardCursor.x * step + tileSize / 2,
    startY + keyboardCursor.y * step + tileSize / 2
  );
  const size = tileSize * 1.24;
  keyboardCursorSprite.width = size;
  keyboardCursorSprite.height = size;
  keyboardCursorSprite.visible = keyboardCursorVisible && currentOverlay === 'none' && !menuMode;
}

function hideKeyboardCursor(): void {
  keyboardCursorVisible = false;
  if (keyboardCursorSprite) keyboardCursorSprite.visible = false;
}

/** Enter/Space on the cursor cell: mirrors the pointer tap paths. */
function activateKeyboardCursor(): void {
  if (!board || menuMode || currentOverlay !== 'none' || isCountdownActive()) return;
  if (solutionPlaying) {
    cancelSolutionPlayback();
    setStatus(t('scene.solution.stopped'), 0xffd166, 2600);
    return;
  }
  if (solutionFinished) return;
  const cur = ensureKeyboardCursor();
  if (!cur) return;
  const tile = board.getTileAt(cur.x, cur.y);
  if (!tile) return;
  keyboardCursorVisible = true;
  if (pendingJokerTarget) {
    handleJokerTargetTap(tile);
    return;
  }
  if (tile.type === 'peg') {
    if (selectedTile === tile) clearSelection();
    else selectTile(tile);
  } else if (selectedTile) {
    if (!tryMove(selectedTile, tile)) {
      setStatus(t('scene.status.invalidTarget'), 0xffaa66);
      sfx.invalid();
    }
  } else {
    setStatus(t('scene.status.selectPegFirst'));
  }
  showKeyboardCursor();
}

function exitDaily(): void {
  dailyMode = false;
  dailyScenario = null;
  dailyDateKey = null;
  duelDateKey = null;
  duelTargetScore = null;
  dailyRewardEarned = 0;
  menuMode = false;
  closeOverlayForce();
  startLevel(resumeChapter);
  applyModeVisibility();
}

const BAD_CHAOS = new Set<string>([
  'ghost',
  'mirrorJoke',
  'storm',
  'blackhole',
  'luckCut',
  'freeze',
  'tornado',
  'timeThief',
  'pickpocket',
  'teleport',
]);

const POSITIVE_CHAOS: ChaosResult['id'][] = ['coinRain', 'gift', 'timeGift', 'jokerGift'];

function isBadChaos(id: string): boolean {
  return BAD_CHAOS.has(id);
}

function applyChaos(): void {
  const before = tileStateSnapshot();
  const result = triggerChaos(
    {
      board,
      jokerDeck,
      chapter: currentChapter,
      chaosLevel: currentConfig.chaosLevel,
      timeLeft,
    },
    currentConfig.chaosPool,
    chaosRng
  );
  if (!result) return;

  if (isBadChaos(result.id)) {
    if (shieldCharges > 0) {
      shieldCharges = 0;
      chaosBlockedCount++;
      statsStore.bump('chaosBlocked');
      analyticsQueue.track('chaos_blocked', { id: result.id });
      comboStreak = 0;
      sfx.shield();
      lastEffectAnimation = `shield-block:${result.id}`;
      // triggerChaos already mutated the board (and possibly the deck via
      // luckCut). Rewind both so "iptal etti" is actually true, then let the
      // pegs visibly fly back behind the shield bubble.
      const mutated = tileStateSnapshot();
      if (result.jokerType) jokerDeck.setAvailable(result.jokerType, true);
      restoreTilesFrom(before);
      spawnFlash(0x7ef9e4, 0.45);
      const metrics = getMetrics();
      spawnExpandingRing(
        metrics.startX + metrics.boardWidth / 2,
        metrics.startY + metrics.boardHeight / 2,
        0x7ef9e4,
        Math.max(metrics.boardWidth, metrics.boardHeight) * 0.62,
        700
      );
      animateBoardChanges(mutated, 0x7ef9e4);
      drawBoard();
      announceEffect(
        '🛡️',
        t('scene.status.shieldWorked'),
        t('scene.status.shieldBlockedDetail', { icon: result.icon, name: result.name }),
        0x7ef9e4,
        1700,
        550
      );
      setStatus(t('scene.status.shieldCancelled', { icon: result.icon, name: result.name }), 0x7ef9e4, 2600);
      refreshHud();
      return;
    }
    if (reverseCharges > 0) {
      reverseCharges = 0;
      chaosReversedCount++;
      statsStore.bump('chaosReversed');
      analyticsQueue.track('chaos_reversed', { id: result.id });
      comboStreak = 0;
      sfx.reverse();
      lastEffectAnimation = `reverse:${result.id}`;
      // Same rewind as the shield: undo the bad mutation first, then apply
      // the positive outcome on the restored board. Diffing against the
      // mutated snapshot makes the pegs fly straight from the bad state to
      // the reward state.
      const mutated = tileStateSnapshot();
      if (result.jokerType) jokerDeck.setAvailable(result.jokerType, true);
      restoreTilesFrom(before);
      const positive = triggerChaos(
        {
          board,
          jokerDeck,
          chapter: currentChapter,
          chaosLevel: currentConfig.chaosLevel,
          timeLeft,
        },
        POSITIVE_CHAOS,
        chaosRng
      );
      if (positive) {
        handleChaosResult(positive, mutated, false);
        announceEffect(
          '🔄',
          t('scene.status.reverseTitle'),
          t('scene.status.reverseDetail', { name: result.name, message: positive.message }),
          0xffd166,
          1700,
          1000
        );
        setStatus(
          t('scene.status.reverseStatus', { name: result.name, icon: positive.icon, message: positive.message }),
          0xffd166,
          2800
        );
        return;
      }
      setStatus(t('scene.status.reverseFizzled'), 0xffd166, 2400);
      animateBoardChanges(mutated, 0xffd166);
      drawBoard();
      refreshHud();
      return;
    }
  }

  handleChaosResult(result, before);
}

function handleChaosResult(
  result: ChaosResult,
  before: Map<string, 'peg' | 'hole'> = new Map(),
  countSurvived = true
): void {
  if (countSurvived && !menuMode) {
    chaosSurvivedCount++;
    statsStore.bump('chaosSurvived');
    missionsStore.add('chaosSurvived', 1);
  }
  comboStreak = 0;
  if (result.timeDelta !== 0 && timeLeft !== null) {
    timeLeft = Math.max(1, timeLeft + result.timeDelta);
  }
  if (result.coinDelta < 0) {
    economyStore.spendCoins(Math.min(economyStore.coins, -result.coinDelta));
  } else if (result.coinDelta > 0) {
    economyStore.addCoins(result.coinDelta);
    statsStore.bump('coinsEarned', result.coinDelta);
    if (!menuMode) missionsStore.add('coinsEarned', result.coinDelta);
  }
  if (result.freezeAt) freezeAt = result.freezeAt;
  if (result.giftHole) giftHole = result.giftHole;

  if (result.effect === 'shake') {
    shakeUntil = performance.now() + 620;
    animateBoardTilt();
  }
  if (result.effect === 'flash') spawnFlash(0xf472b6, 0.42);

  const good = !isBadChaos(result.id);
  lastEffectAnimation = `chaos:${result.id}`;
  if (result.freezeAt || result.giftHole) {
    const pos = result.freezeAt ?? result.giftHole;
    if (pos) {
      animateCellFlash(pos, result.freezeAt ? 0x9fe8ff : 0xffd166, result.freezeAt ? 'freeze' : 'gift');
    }
  }

  announceEffect(result.icon, result.name, result.message, good ? 0x7cf57c : 0xff9a76, 1700, 550);
  playChaosAnimation(result, before, good ? 0x7cf57c : 0xff7b7b);
  if (!menuMode) analyticsQueue.track('chaos_seen', { id: result.id, good });
  setStatus(`${result.icon} ${result.name}: ${result.message}`, 0xffd166, 3000);
  if (!menuMode) {
    if (good) sfx.chaosGood();
    else sfx.chaosBad();
  }
  vibrate(good ? [12, 30, 12] : [22, 40, 22]);
  drawBoard();
  refreshHud();
  // Resource/joker outcomes happen off-board; point at the changed HUD
  // element after the rebuild so the player sees exactly what moved.
  if (result.coinDelta > 0) {
    spawnScorePopup(coinText.x + coinText.width / 2, coinText.y + 24, `+${result.coinDelta} 🪙`, 0xffd166);
    if (result.id === 'coinRain') animateCoinRain();
  } else if (result.coinDelta < 0) {
    spawnScorePopup(coinText.x + coinText.width / 2, coinText.y + 24, `${result.coinDelta} 🪙`, 0xff7b7b);
    spawnBurst(coinText.x + coinText.width / 2, coinText.y + 8, 0x8a93b8);
  }
  if (result.timeDelta > 0) {
    spawnScorePopup(infoText.x + infoText.width / 2, infoText.y + 24, t('scene.hud.timeGain', { n: result.timeDelta }), 0x7cf57c);
  } else if (result.timeDelta < 0) {
    spawnScorePopup(infoText.x + infoText.width / 2, infoText.y + 24, t('scene.hud.timeLoss', { n: result.timeDelta }), 0xff7b7b);
  }
  if (result.jokerType && result.id === 'luckCut') {
    highlightJokerButton(result.jokerType, 'lost');
  } else if (result.jokerType && result.id === 'jokerGift') {
    highlightJokerButton(result.jokerType, 'gain');
  }
}

/** Queue a chaos event to fire after a beat (replaces any queued joke). */
function scheduleChaos(delayMs: number, opening = false): void {
  pendingChaosAt = performance.now() + delayMs;
  pendingChaosWarned = false;
  pendingChaosOpening = opening;
}

function cancelPendingChaos(): void {
  pendingChaosAt = 0;
  pendingChaosWarned = false;
  pendingChaosOpening = false;
}

/**
 * Fire a queued chaos when its time comes. Waits while a panel/animation is
 * up so the joke never plays hidden behind the countdown panel or a menu.
 * The opening joke gets an on-screen warning shortly before it fires.
 */
function tickPendingChaos(now: number): void {
  if (solutionPlaying) {
    pendingChaosAt = 0;
    pendingChaosWarned = false;
    pendingChaosOpening = false;
    return;
  }
  if (!pendingChaosAt) return;
  if (menuMode || currentOverlay !== 'none' || levelTransitioning || isAnimating || isCountdownActive()) {
    return;
  }
  if (pendingChaosOpening && !pendingChaosWarned && now >= pendingChaosAt - CHAOS_WARN_BEFORE_MS) {
    pendingChaosWarned = true;
    setStatus(t('scene.status.chaosWarning'), 0xffb347, CHAOS_WARN_BEFORE_MS + 400);
    sfx.tick();
    const metrics = getMetrics();
    spawnExpandingRing(
      metrics.startX + metrics.boardWidth / 2,
      metrics.startY + metrics.boardHeight / 2,
      0xffb347,
      Math.max(metrics.boardWidth, metrics.boardHeight) * 0.62,
      700
    );
  }
  if (now >= pendingChaosAt) {
    cancelPendingChaos();
    applyChaos();
  }
}

function maybeChaosAfterMove(): boolean {
  if (currentConfig.chaosLevel <= 0 || currentOverlay !== 'none') return false;
  const chance = Math.min(0.22, 0.04 + currentConfig.chaosLevel * 0.045);
  if (chaosRng() < chance) {
    // Let the player absorb their own move's result for a beat first.
    scheduleChaos(MOVE_CHAOS_DELAY_MS, false);
    return true;
  }
  return false;
}

function finishLevel(reason: 'cleared' | 'stuck' | 'timeout'): void {
  if (levelTransitioning) return;
  levelTransitioning = true;
  cancelPendingChaos();

  const remaining = board.getRemainingPegs();
  const stars = starsForResult(remaining, currentConfig.passLimit);
  const passed = reason !== 'timeout' && (reason === 'cleared' || stars > 0);
  const failReason = passed
    ? null
    : reason === 'timeout'
      ? t('scene.status.failTimeout', { remaining, limit: currentConfig.passLimit })
      : t('scene.status.failStuck', { remaining, limit: currentConfig.passLimit, extra: remaining - currentConfig.passLimit });
  const breakdown = currentScoreBreakdown(passed);
  if (passed) sfx.win();
  else sfx.lose();

  if (dailyMode && dailyScenario && dailyDateKey) {
    const previousDailyScore = dailyStore.getRecord(dailyDateKey)?.score ?? 0;
    const dailyRecord = dailyStore.recordResult(dailyDateKey, dailyScenario.id, stars, remaining, passed, breakdown.total);
    let xpGain = 0;
    let leveledUp = false;
    if (passed) {
      xpGain = xpAwardForScore(breakdown.total - previousDailyScore, stars);
      if (xpGain > 0) {
        const result = progressStore.addXp(xpGain);
        leveledUp = result.leveledUp;
      }
    }
    dailyRewardEarned = 0;
    if (passed && !dailyStore.hasReward(dailyDateKey)) {
      dailyRewardEarned = dailyScenario.coinBonus + stars * 3;
      economyStore.addCoins(dailyRewardEarned);
      dailyStore.markReward(dailyDateKey);
    }
    if (passed) {
      recordScore({
        mode: 'daily',
        chapter: null,
        seasonKey: null,
        label: `${dailyScenario.icon} ${scenarioName(dailyScenario)}`,
        score: breakdown.total,
        stars,
        remaining,
        date: dailyDateKey,
      });
    }

    if (passed) {
      statsStore.bump('wins');
      statsStore.bump('dailyWins');
      if (remaining <= 1) statsStore.bump('perfectClears');
      if (dailyRewardEarned > 0) statsStore.bump('coinsEarned', dailyRewardEarned);
      missionsStore.add('wins', 1);
      missionsStore.add('dailyWins', 1);
      if (remaining <= 1) missionsStore.add('perfectClears', 1);
      if (usedJokers.size === 0) missionsStore.add('noJokerWins', 1);
      if (dailyRewardEarned > 0) missionsStore.add('coinsEarned', dailyRewardEarned);
    }
    analyticsQueue.track(passed ? 'level_complete' : 'level_fail', {
      chapter: null,
      daily: true,
      stars,
      score: breakdown.total,
      remaining,
      reason,
    });
    lastLevelResult = {
      stars,
      remaining,
      passed,
      score: breakdown,
      xpGain,
      leveledUp,
      earnedCoins: dailyRewardEarned,
      failReason,
    };
    refreshHud();
    setStatus(
      passed
        ? t('scene.status.dailyComplete', {
            score: formatPoints(breakdown.total),
            reward:
              dailyRewardEarned > 0
                ? t('scene.status.dailyRewardCoins', { n: dailyRewardEarned })
                : t('scene.status.dailyRewardTaken'),
            xp: xpGain > 0 ? t('scene.status.xpDotted', { n: xpGain }) : '',
            level: leveledUp ? t('scene.status.levelUpSuffix') : '',
          })
        : t('scene.status.dailyFailed', {
            reason: failReason ?? t('scene.status.dailyFailedGeneric'),
          }),
      passed ? 0x7cf57c : 0xff7b7b
    );
    if (leveledUp) showToast(t('scene.toast.levelUp', { level: progressStore.playerLevel }), 0xffd166);
    else if (dailyRecord.freezeEarned) {
      showToast(t('scene.toast.streakFreezeEarned', { freezes: dailyStore.freezes, max: STREAK_FREEZE_MAX }), 0x9fe8ff);
      analyticsQueue.track('streak_freeze_earned', {});
    }
    else if (passed) showMissionCompletionToast();
    // Today's daily is recorded: move reminders to tomorrow evening onwards.
    void syncDailyReminder(true);
    currentOverlay = 'level-end';
    renderOverlay();
    return;
  }

  let earned = 0;
  let xpGain = 0;
  let leveledUp = false;
  if (passed) {
    const previousBestScore = progressStore.getRecord(currentChapter)?.bestScore ?? 0;
    progressStore.recordResult(currentChapter, stars, remaining, breakdown.total);
    xpGain = xpAwardForScore(breakdown.total - previousBestScore, stars);
    if (xpGain > 0) {
      const xpResult = progressStore.addXp(xpGain);
      leveledUp = xpResult.leveledUp;
    }
    progressStore.unlock(Math.min(TOTAL_CHAPTERS, currentChapter + 1));
    if (!progressStore.isRewarded(currentChapter)) {
      earned = coinsForStars(stars);
      economyStore.addCoins(earned);
      progressStore.markRewarded(currentChapter);
    }
    progressStore.setCurrentChapter(Math.min(TOTAL_CHAPTERS, currentChapter + 1));
    resumeChapter = Math.min(TOTAL_CHAPTERS, currentChapter + 1);
    const season = SEASONS[getSeasonKey(currentChapter)];
    recordScore({
      mode: 'chapter',
      chapter: currentChapter,
      seasonKey: getSeasonKey(currentChapter),
      label: `${season?.emoji ?? ''} ${season ? getSeasonName(season.key) : t('common.chapter')} · ${currentConfig.indexInSeason}`,
      score: breakdown.total,
      stars,
      remaining,
      date: localDateKey(),
    });
  }

  if (passed) {
    statsStore.bump('wins');
    if (remaining <= 1) statsStore.bump('perfectClears');
    if (earned > 0) statsStore.bump('coinsEarned', earned);
    missionsStore.add('wins', 1);
    if (remaining <= 1) missionsStore.add('perfectClears', 1);
    if (usedJokers.size === 0) missionsStore.add('noJokerWins', 1);
    if (earned > 0) missionsStore.add('coinsEarned', earned);
  }
  analyticsQueue.track(passed ? 'level_complete' : 'level_fail', {
    chapter: currentChapter,
    daily: false,
    stars,
    score: breakdown.total,
    remaining,
    reason,
  });
  lastLevelResult = { stars, remaining, passed, score: breakdown, xpGain, leveledUp, earnedCoins: earned, failReason };
  refreshHud();
  setStatus(
    passed
      ? t('scene.status.chapterPassed', {
          score: formatPoints(breakdown.total),
          earned,
          xp: xpGain > 0 ? t('scene.status.xpSuffix', { n: xpGain }) : '',
          level: leveledUp ? t('scene.status.levelUpSuffixDot') : '',
        })
      : t('scene.status.chapterFailed', {
          reason: failReason ?? t('scene.status.chapterFailedGeneric'),
        }),
    passed ? 0xffd166 : 0xff7b7b
  );
  if (leveledUp) showToast(t('scene.toast.levelUp', { level: progressStore.playerLevel }), 0xffd166);
  else if (passed) showMissionCompletionToast();
  currentOverlay = 'level-end';
  renderOverlay();
}

function openOverlay(kind: 'map' | 'shop' | 'daily' | 'leaderboard'): void {
  if (isAnimating || levelTransitioning) return;
  cancelSolutionPlayback();
  currentOverlay = kind;
  renderOverlay();
}

function disposeJokerDemo(): void {
  if (jokerDemo) {
    jokerDemo.destroy();
    jokerDemo = null;
  }
}

function openJokerInfo(joker: Joker): void {
  if (isAnimating || levelTransitioning || isCountdownActive()) return;
  if (currentOverlay !== 'none' && currentOverlay !== 'joker-info') return;
  disposeJokerDemo();
  jokerInfoJoker = joker;
  currentOverlay = 'joker-info';
  renderOverlay();
}

/**
 * Joker button tap: first-ever use opens the guide overlay; afterwards the
 * joker aims directly on the board (or fires instantly for buffs). Used or
 * unowned jokers still open the guide (state + market path live there).
 */
function onJokerButtonTap(joker: Joker): void {
  if (isAnimating || levelTransitioning || currentOverlay !== 'none' || isCountdownActive() || solutionPlaying || solutionFinished) return;
  if (pendingJokerTarget?.joker.type === joker.type) {
    cancelJokerTargeting();
    return;
  }
  if (tutorialPhase) {
    setStatus(t('scene.tutorial.hintBlocked'), 0xffd166, 2600);
    sfx.invalid();
    return;
  }
  const blockedByDaily = dailyMode && dailyScenario?.allowJokers === false;
  const isFree = freeJokers.has(joker.type);
  const usable = !usedJokers.has(joker.type) && !blockedByDaily && (isFree || economyStore.getInventory(joker.type) > 0);
  if (!usable || !hasSeenJoker(joker.type)) {
    openJokerInfo(joker);
    return;
  }
  startJokerTargetingOrActivate(joker);
}

function startJokerTargetingOrActivate(joker: Joker): void {
  if (jokerTargetKind(joker.type) === 'instant') {
    activateJoker(joker);
    return;
  }
  pendingJokerTarget = { joker, phase: 'peg', peg: null };
  selectedTile = null;
  drawBoard();
  setStatus(t(jokerTargetHintKey(joker, 'peg')), 0xffd166, 4000);
  vibrate(8);
  sfx.select();
}

function confirmJokerUse(): void {
  const joker = jokerInfoJoker;
  if (!joker) return;
  disposeJokerDemo();
  jokerInfoJoker = null;
  currentOverlay = 'none';
  clearContainer(overlayLayer);
  markJokerSeen(joker.type);
  startJokerTargetingOrActivate(joker);
}

function openMenu(): void {
  if (isAnimating) return;
  cancelSolutionPlayback();
  if (tutorialPhase && tutorialPhase !== 'done') tutorialPhase = null;
  clearPendingJokerTarget();
  if (tutorialLayer) updateTutorialPanel();
  disposeJokerDemo();
  jokerInfoJoker = null;
  boardPointer = null;
  dragGhost?.destroy();
  dragGhost = null;
  selectedTile = null;
  levelTransitioning = false;
  menuMode = true;
  currentOverlay = 'menu';
  applyModeVisibility();
  renderOverlay();
}

function launchGame(chapter: number, options: { daily?: boolean; tutorial?: boolean } = {}): void {
  disposeJokerDemo();
  jokerInfoJoker = null;
  menuMode = false;
  currentOverlay = 'none';
  clearContainer(overlayLayer);
  startLevel(chapter, options);
  applyModeVisibility();
  applyLayout(true);
  if (!options.daily && (options.tutorial || !isOnboardingSeen())) {
    startTutorial();
  }
}

function recordScore(input: {
  mode: ScoreMode;
  chapter: number | null;
  seasonKey: string | null;
  label: string;
  score: number;
  stars: number;
  remaining: number;
  date: string;
}): void {
  if (input.stars <= 0) return;
  leaderboardStore.add({
    name: profileStore.displayName,
    mode: input.mode,
    chapter: input.chapter,
    seasonKey: input.seasonKey,
    label: input.label,
    score: input.score,
    stars: input.stars,
    remaining: input.remaining,
    moves: board.moveIndex,
    date: input.date,
  });
  markLocalDataChanged();
}

function maybePromptName(): void {
  if (profileStore.hasName()) return;
  openNameDialog({
    title: t('scene.dialog.nameTitle'),
    hint: t('scene.dialog.firstHint'),
    allowCancel: false,
    onSubmit: name => {
      profileStore.name = name;
      renderOverlay();
      refreshHud();
    },
  });
}

function promptRename(): void {
  openNameDialog({
    current: profileStore.name,
    allowCancel: true,
    title: t('scene.dialog.renameTitle'),
    hint: t('scene.dialog.renameHint'),
    onSubmit: name => {
      profileStore.name = name;
      renderOverlay();
      refreshHud();
    },
  });
}

function closeOverlay(): void {
  if (currentOverlay === 'level-end') return;
  settingsResetArmed = false;
  cloudDeleteArmed = false;
  disposeJokerDemo();
  jokerInfoJoker = null;
  if (menuMode) {
    currentOverlay = 'menu';
    renderOverlay();
    return;
  }
  currentOverlay = 'none';
  clearContainer(overlayLayer);
}

function overlayFrame(title: string, canClose: boolean): {
  width: number; height: number; x: number; y: number;
} {
  clearContainer(overlayLayer);
  const w = app.screen.width;
  const h = app.screen.height;

  const dim = new PIXI.Graphics().rect(0, 0, w, h).fill({ color: 0x050810, alpha: 0.88 });
  dim.eventMode = 'static';
  if (canClose) dim.on('pointerup', closeOverlay);
  overlayLayer.addChild(dim);

  const width = Math.min(w - safeInsets.left - safeInsets.right - 20, 640);
  const height = Math.min(h - safeInsets.top - safeInsets.bottom - 20, 580);
  const x = safeInsets.left + (w - safeInsets.left - safeInsets.right - width) / 2;
  const y = safeInsets.top + (h - safeInsets.top - safeInsets.bottom - height) / 2;
  const panel = makePanel(x, y, width, height);
  panel.eventMode = 'static';
  overlayLayer.addChild(panel);

  const titleText = makeText(title, {
    fontFamily: 'Orbitron, Arial',
    fontSize: isCompact() ? 15 : 19,
    fill: 0xffd166,
    fontWeight: 'bold',
    align: 'center',
    wordWrap: true,
    wordWrapWidth: width - 90,
  });
  titleText.anchor.set(0.5, 0);
  titleText.position.set(w / 2, y + 16);
  overlayLayer.addChild(titleText);

  if (canClose) {
    const close = new UIButton('✕', closeOverlay, { width: 28, height: 26, fontSize: 14 });
    close.position.set(x + width - 36, y + 12);
    overlayLayer.addChild(close);
  }

  return { width, height, x, y };
}

function renderOverlay(): void {
  if (currentOverlay === 'none') return;
  if (currentOverlay === 'menu') renderMenuOverlay();
  else if (currentOverlay === 'map') renderMapOverlay();
  else if (currentOverlay === 'shop') renderShopOverlay();
  else if (currentOverlay === 'daily') renderDailyOverlay();
  else if (currentOverlay === 'leaderboard') renderLeaderboardOverlay();
  else if (currentOverlay === 'achievements') renderAchievementsOverlay();
  else if (currentOverlay === 'missions') renderMissionsOverlay();
  else if (currentOverlay === 'settings') renderSettingsOverlay();
  else if (currentOverlay === 'joker-info') renderJokerInfoOverlay();
  else renderResultOverlay();
}

function renderJokerInfoOverlay(): void {
  const joker = jokerInfoJoker;
  if (!joker) return;
  disposeJokerDemo();

  const guide = jokerGuide(joker.type);
  const { width, height, x, y } = overlayFrame(`${joker.icon} ${joker.name}`, true);
  const compact = isCompact();
  const pad = compact ? 16 : 22;
  const contentWidth = width - pad * 2;

  const owned = economyStore.getInventory(joker.type);
  const free = freeJokers.has(joker.type);
  const used = usedJokers.has(joker.type);
  const blockedByDaily = dailyMode && dailyScenario?.allowJokers === false;
  const usable = !used && !blockedByDaily && (free || owned > 0);
  const price = JOKER_PRICES[joker.type];
  const availability = used
    ? t('scene.overlay.jokerInfo.used')
    : blockedByDaily
      ? t('scene.overlay.jokerInfo.blockedDaily')
      : free
        ? t('scene.overlay.jokerInfo.freeAd')
        : owned > 0
          ? t('scene.overlay.jokerInfo.owned', { n: owned })
          : t('scene.overlay.jokerInfo.none', { price });

  const summary = makeText(guide.summary, {
    fontSize: compact ? 11 : 13,
    fill: 0xd6def2,
    wordWrap: true,
    wordWrapWidth: contentWidth,
    lineHeight: compact ? 15 : 18,
  });
  summary.position.set(x + pad, y + (compact ? 42 : 50));
  overlayLayer.addChild(summary);

  const availabilityText = makeText(availability, {
    fontSize: compact ? 10 : 11,
    fill: usable ? 0x7cf57c : 0xffaa66,
    wordWrap: true,
    wordWrapWidth: contentWidth,
    lineHeight: compact ? 13 : 15,
  });
  availabilityText.position.set(x + pad, summary.y + summary.height + 4);
  overlayLayer.addChild(availabilityText);

  const showSteps = height >= 380;
  let stepsBottom = availabilityText.y + availabilityText.height;
  if (showSteps) {
    const steps = makeText(
      guide.steps.map((step, index) => `${index + 1}. ${step}`).join('   '),
      {
        fontSize: compact ? 10 : 11,
        fill: 0xaeb8d0,
        wordWrap: true,
        wordWrapWidth: contentWidth,
        lineHeight: compact ? 13 : 15,
      }
    );
    steps.position.set(x + pad, availabilityText.y + availabilityText.height + 6);
    overlayLayer.addChild(steps);
    stepsBottom = steps.y + steps.height;
  }

  const buttonHeight = compact ? 38 : 42;
  const buttonY = y + height - buttonHeight - 10;
  const demoTop = stepsBottom + (compact ? 8 : 12);
  const demoHeight = Math.max(70, buttonY - 10 - demoTop);
  const demoWidth = contentWidth;
  const demo = createJokerDemo(joker, demoWidth, demoHeight, app.ticker);
  demo.view.position.set(x + pad, demoTop);
  overlayLayer.addChild(demo.view);
  jokerDemo = demo;

  const closeButton = new UIButton(t('common.close'), closeOverlay, {
    width: 92,
    height: buttonHeight,
    fontSize: compact ? 11 : 12,
    fill: 0x252b46,
    stroke: 0x5f6f9c,
  });

  const useButton = new UIButton(
    used ? t('scene.overlay.jokerInfo.usedButton') : usable ? t('scene.overlay.jokerInfo.useButton') : `🛒 ${t('common.shop')}`,
    () => {
      if (used) return;
      if (!usable) {
        disposeJokerDemo();
        jokerInfoJoker = null;
        currentOverlay = 'shop';
        renderOverlay();
        return;
      }
      confirmJokerUse();
    },
    {
      width: usable || !used ? 132 : 112,
      height: buttonHeight,
      fontSize: compact ? 11 : 12,
      fill: usable ? 0x224530 : 0x2c2a52,
      stroke: usable ? 0x4ade80 : 0x8f8ad0,
      glow: usable ? 0x4ade80 : 0x8f8ad0,
    }
  );
  if (used) useButton.setEnabled(false);

  const totalWidth = closeButton.widthValuePx + useButton.widthValuePx + 10;
  let buttonX = x + Math.max(pad, (width - totalWidth) / 2);
  closeButton.position.set(buttonX, buttonY);
  overlayLayer.addChild(closeButton);
  buttonX += closeButton.widthValuePx + 10;
  useButton.position.set(buttonX, buttonY);
  overlayLayer.addChild(useButton);
}

function renderMenuOverlay(): void {
  clearContainer(overlayLayer);
  const w = app.screen.width;
  const h = app.screen.height;
  const compact = isCompact();
  const short = h < 520;
  const centerX = w / 2;

  const backdrop = new PIXI.Graphics().rect(0, 0, w, h).fill({ color: 0x050810, alpha: 0.94 });
  backdrop.eventMode = 'static';
  overlayLayer.addChild(backdrop);

  const decor = new PIXI.Graphics();
  const decorRadius = Math.min(w, h) * (short ? 0.38 : 0.44);
  decor
    .circle(centerX, h * (short ? 0.32 : 0.27), decorRadius)
    .stroke({ width: 1, color: 0x2a4d7a, alpha: 0.28 });
  decor
    .circle(centerX, h * (short ? 0.32 : 0.27), decorRadius * 0.72)
    .stroke({ width: 1, color: 0x7ef9e4, alpha: 0.14 });
  decor
    .circle(centerX, h * (short ? 0.32 : 0.27), decorRadius * 1.22)
    .stroke({ width: 1, color: 0x2a4d7a, alpha: 0.12 });
  overlayLayer.addChild(decor);

  const panelW = Math.min(w - safeInsets.left - safeInsets.right - 28, 460);
  const panelX = centerX - panelW / 2;
  let cursorY = safeInsets.top + (short ? 12 : Math.max(20, h * 0.055));

  const title = makeText('SOLO TEST', {
    fontFamily: 'Orbitron, Arial',
    fontSize: short ? 26 : compact ? 32 : 42,
    fill: 0xffd166,
    fontWeight: 'bold',
    letterSpacing: short ? 2 : 4,
    align: 'center',
    dropShadow: { color: 0x000000, alpha: 0.75, blur: 8, distance: 3, angle: Math.PI / 2 },
  });
  title.anchor.set(0.5, 0);
  title.position.set(centerX, cursorY);
  overlayLayer.addChild(title);
  cursorY += (short ? 26 : compact ? 32 : 42) + 2;

  const subtitle = makeText(t('scene.menu.subtitle'), {
    fontFamily: 'Orbitron, Arial',
    fontSize: short ? 9 : compact ? 11 : 13,
    fill: 0x7ef9e4,
    align: 'center',
    letterSpacing: 2,
  });
  subtitle.anchor.set(0.5, 0);
  subtitle.position.set(centerX, cursorY);
  overlayLayer.addChild(subtitle);
  cursorY += (short ? 12 : 16) + 12;

  const cardH = short ? 44 : 66;
  const card = new PIXI.Graphics();
  card
    .roundRect(panelX + 4, cursorY + 4, panelW - 8, cardH, 14)
    .fill({ color: 0x000000, alpha: 0.22 });
  card
    .roundRect(panelX, cursorY, panelW, cardH, 14)
    .fill({ color: 0x121d38, alpha: 0.96 })
    .stroke({ width: 1.5, color: 0x3d5a8a, alpha: 0.9 });
  card
    .roundRect(panelX + 3, cursorY + 3, panelW - 6, Math.max(14, cardH * 0.4), 11)
    .fill({ color: 0xffffff, alpha: 0.04 });
  overlayLayer.addChild(card);

  const nameText = makeText(`👤 ${profileStore.displayName}`, {
    fontFamily: 'Orbitron, Arial',
    fontSize: short ? 12 : compact ? 14 : 16,
    fill: 0xffffff,
    fontWeight: 'bold',
  });
  nameText.position.set(panelX + 14, cursorY + (short ? 6 : 9));
  overlayLayer.addChild(nameText);
  fitLabel(nameText, panelW - 184);

  const playerLevel = progressStore.playerLevel;
  const statsText = makeText(
    `🪙 ${economyStore.coins}    ★ ${progressStore.totalStars()}/${TOTAL_CHAPTERS * 3}${
      short ? `    ⭐ Lv${playerLevel}` : ''
    }`,
    { fontSize: short ? 10 : 12, fill: 0xffd166 }
  );
  statsText.position.set(panelX + 14, cursorY + (short ? 22 : 32));
  overlayLayer.addChild(statsText);
  fitLabel(statsText, panelW - 184);

  if (!short) {
    const levelText = makeText(
      t('scene.menu.levelLine', {
        level: playerLevel,
        title: playerTitleForLevel(playerLevel),
        best: formatPoints(progressStore.totalBestScore()),
      }),
      { fontSize: 11, fill: 0x9fe8ff }
    );
    levelText.position.set(panelX + 14, cursorY + 48);
    overlayLayer.addChild(levelText);
    fitLabel(levelText, panelW - 184);
  }

  const soundButton = new UIButton(isSoundEnabled() ? '🔊' : '🔇', () => {
    setSoundEnabled(!isSoundEnabled());
    if (isSoundEnabled()) sfx.click();
    renderOverlay();
  }, {
    width: 34, height: 34, fontSize: 15, fill: 0x1b2a4a, stroke: 0x5574b8,
  });
  soundButton.position.set(panelX + panelW - 88, cursorY + (cardH - 34) / 2);
  overlayLayer.addChild(soundButton);

  const musicButton = new UIButton('🎵', () => {
    setMusicEnabled(!isMusicEnabled());
    if (isMusicEnabled()) sfx.click();
    renderOverlay();
  }, {
    width: 34, height: 34, fontSize: 15,
    fill: isMusicEnabled() ? 0x2c2a1c : 0x1b2a4a,
    stroke: isMusicEnabled() ? 0xffd166 : 0x5574b8,
  });
  musicButton.position.set(panelX + panelW - 132, cursorY + (cardH - 34) / 2);
  overlayLayer.addChild(musicButton);

  const edit = new UIButton('✎', promptRename, {
    width: 34, height: 34, fontSize: 16, fill: 0x1b2a4a, stroke: 0x7ef9e4,
  });
  edit.position.set(panelX + panelW - 44, cursorY + (cardH - 34) / 2);
  overlayLayer.addChild(edit);
  cursorY += cardH + (short ? 10 : 14);

  if (pendingComeback) {
    const comebackText = makeText(
      t('scene.menu.comeback', { days: pendingComeback.days, amount: pendingComeback.amount }),
      { fontSize: short ? 10 : 12, fill: 0xffd166, align: 'center', wordWrap: true, wordWrapWidth: panelW - 16 }
    );
    comebackText.anchor.set(0.5, 0);
    comebackText.position.set(centerX, cursorY);
    overlayLayer.addChild(comebackText);
    cursorY += comebackText.height + (short ? 6 : 10);
  }

  const primaryH = short ? 46 : 54;
  const play = new UIButton(t('scene.menu.playChapter', { n: resumeChapter }), () => {
    launchGame(resumeChapter);
  }, {
    width: panelW,
    height: primaryH,
    fontSize: short ? 13 : compact ? 15 : 17,
    fill: 0x1e5c62,
    stroke: 0x7ef9e4,
    glow: 0x7ef9e4,
  });
  play.position.set(panelX, cursorY);
  overlayLayer.addChild(play);
  cursorY += primaryH + (short ? 8 : 12);

  const claimableMissions =
    missionsStore.claimableCount('daily', missionOptions()) > 0 ||
    missionsStore.claimableCount('weekly', missionOptions()) > 0 ||
    missionsStore.canClaimChest('daily', missionOptions()) ||
    missionsStore.canClaimChest('weekly', missionOptions()) ||
    missionsStore.nextClaimableSeasonTier(progressStore.totalStars()) !== null;
  const secondary: Array<[string, () => void, number]> = [
    [t('scene.menu.dailyBoard'), () => openOverlay('daily'), 0x3b2f66],
    [claimableMissions ? t('scene.menu.missionsGift') : t('scene.menu.missions'), () => { missionsTab = 'daily'; currentOverlay = 'missions'; renderOverlay(); }, 0x4a2c1c],
    [t('scene.menu.chapters'), () => openOverlay('map'), 0x1b2444],
    [t('scene.menu.leaderboard'), () => openOverlay('leaderboard'), 0x274b3f],
    [`🛒 ${t('common.shop')}`, () => openOverlay('shop'), 0x1b2a4a],
    [t('scene.menu.achievements'), () => { currentOverlay = 'achievements'; renderOverlay(); }, 0x4a3a1c],
    [t('scene.menu.howToPlay'), () => launchGame(resumeChapter, { tutorial: true }), 0x1e3a4a],
    [t('scene.menu.settings'), () => { currentOverlay = 'settings'; renderOverlay(); }, 0x25324a],
  ];
  const gridCols = short && w > 600 ? 4 : 2;
  const gridRows = Math.ceil(secondary.length / gridCols);
  const gridGap = 8;
  const cellW = (panelW - gridGap * (gridCols - 1)) / gridCols;
  const gridH = short ? 40 : compact ? 42 : 46;
  secondary.forEach(([label, handler, fill], index) => {
    const button = new UIButton(label, handler, {
      width: cellW,
      height: gridH,
      fontSize: short ? 11 : compact ? 12 : 14,
      fill,
      stroke: 0x5574b8,
    });
    button.position.set(
      panelX + (index % gridCols) * (cellW + gridGap),
      cursorY + Math.floor(index / gridCols) * (gridH + gridGap)
    );
    overlayLayer.addChild(button);
  });
  cursorY += gridRows * (gridH + gridGap) - gridGap;

  const footer = makeText(t('scene.menu.footer'), {
    fontSize: short ? 9 : 11,
    fill: 0x8f9cba,
    align: 'center',
  });
  footer.anchor.set(0.5, 0);
  footer.position.set(centerX, Math.min(h - safeInsets.bottom - 16, cursorY + (short ? 8 : 14)));
  overlayLayer.addChild(footer);
}

function renderLeaderboardOverlay(): void {
  const { width, height, x, y } = overlayFrame(t('scene.overlay.leaderboard.title'), true);
  const compact = isCompact();
  const short = height < 440;

  const sub = makeText(
    t('scene.overlay.leaderboard.subtitle', { player: profileStore.displayName }),
    { fontSize: short ? 9 : 11, fill: 0x9fb0d0, align: 'center', wordWrap: true, wordWrapWidth: width - 40 }
  );
  sub.anchor.set(0.5, 0);
  sub.position.set(app.screen.width / 2, y + 40);
  overlayLayer.addChild(sub);

  const filters: Array<{ id: 'all' | ScoreMode; label: string }> = [
    { id: 'all', label: t('scene.overlay.leaderboard.filterAll') },
    { id: 'chapter', label: t('common.chapter') },
    { id: 'daily', label: t('scene.overlay.leaderboard.filterDaily') },
  ];
  const filterWidth = (width - 44 - 10) / 3;
  filters.forEach((filter, index) => {
    const active = leaderboardFilter === filter.id;
    const button = new UIButton(filter.label, () => {
      leaderboardFilter = filter.id;
      renderOverlay();
    }, {
      width: filterWidth,
      height: 30,
      fontSize: compact ? 10 : 12,
      fill: active ? 0x2a4d7a : 0x1b2444,
      stroke: active ? 0x7ef9e4 : 0x3d5a8a,
    });
    button.position.set(x + 22 + index * (filterWidth + 5), y + 60);
    overlayLayer.addChild(button);
  });

  const entries = leaderboardStore.top(20, leaderboardFilter === 'all' ? undefined : leaderboardFilter);
  const listTop = y + 100;
  const listBottom = y + height - (compact ? 26 : 34);
  const available = Math.max(60, listBottom - listTop);
  const visibleCount = Math.min(entries.length, Math.max(3, Math.floor(available / (short ? 32 : 38))));
  const rowH = visibleCount > 0
    ? Math.max(30, Math.min(48, (available - 4 * (visibleCount - 1)) / visibleCount))
    : 40;

  if (entries.length === 0) {
    const empty = makeText(t('scene.overlay.leaderboard.empty'), {
      fontSize: compact ? 11 : 14,
      fill: 0xaeb8d0,
      align: 'center',
      wordWrap: true,
      wordWrapWidth: width - 60,
    });
    empty.anchor.set(0.5, 0);
    empty.position.set(app.screen.width / 2, listTop + available / 3);
    overlayLayer.addChild(empty);
    return;
  }

  entries.slice(0, visibleCount).forEach((entry, index) => {
    const rowY = listTop + index * (rowH + 4);
    const row = new PIXI.Graphics();
    row
      .roundRect(x + 18, rowY, width - 36, rowH, 10)
      .fill({ color: index % 2 === 0 ? 0x152044 : 0x101a34, alpha: 0.92 })
      .stroke({ width: 1, color: index === 0 ? 0xffd166 : 0x2e4779, alpha: index === 0 ? 0.65 : 0.45 });
    overlayLayer.addChild(row);

    const rankText = makeText(
      index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `#${index + 1}`,
      { fontSize: short ? 12 : 15, fill: 0xffffff, align: 'center' }
    );
    rankText.anchor.set(0.5, 0.5);
    rankText.position.set(x + 40, rowY + rowH / 2);
    overlayLayer.addChild(rankText);

    const nameText = makeText(entry.name, {
      fontSize: short ? 10 : 12,
      fill: 0xffffff,
      fontWeight: 'bold',
    });
    nameText.position.set(x + 64, rowY + (short ? 5 : 7));
    overlayLayer.addChild(nameText);
    fitLabel(nameText, (width - 200) * 0.55);

    const labelText = makeText(`${entry.mode === 'daily' ? '📅' : '🗺️'} ${entry.label}`, {
      fontSize: short ? 8 : 10,
      fill: 0x9fb0d0,
    });
    labelText.position.set(x + 64, rowY + (short ? 19 : 25));
    overlayLayer.addChild(labelText);
    fitLabel(labelText, (width - 200) * 0.62);

    const scoreText = makeText(`⭐ ${formatPoints(entry.score)}`, {
      fontFamily: 'Orbitron, Arial',
      fontSize: short ? 11 : 13,
      fontWeight: 'bold',
      fill: 0xffd166,
      align: 'right',
    });
    scoreText.anchor.set(1, 0);
    scoreText.position.set(x + width - 32, rowY + (rowH >= 38 ? 5 : Math.max(4, rowH / 2 - 7)));
    overlayLayer.addChild(scoreText);

    if (rowH >= 38) {
      const detailText = makeText(
        t('scene.overlay.leaderboard.detail', { stars: formatStars(entry.stars), remaining: entry.remaining, moves: entry.moves }),
        { fontSize: short ? 8 : 9, fill: 0x9fb0d0, align: 'right' }
      );
      detailText.anchor.set(1, 0);
      detailText.position.set(x + width - 32, rowY + 25);
      overlayLayer.addChild(detailText);
    }
  });
}

function renderDailyOverlay(): void {
  const dateKey = duelDateKey ?? localDateKey();
  const scenario = getDailyScenario(dateKey);
  const record = dailyStore.getRecord(dateKey);
  const { width, height, x, y } = overlayFrame(t('scene.overlay.daily.title'), true);
  const { compact, short } = getMetrics();

  const cardX = x + 16;
  const cardY = y + (short ? 42 : 48);
  const cardW = width - 32;
  // Reserve room below the card for the freeze message + button and the play
  // button; the old short reserve let them overlap the card and record line.
  const cardH = Math.min(height - (short ? 190 : 162), compact ? 300 : 340);
  const tightCard = short && cardH < 170;

  const card = new PIXI.Graphics();
  card
    .roundRect(cardX, cardY, cardW, cardH, 16)
    .fill({ color: 0x0b1228, alpha: 0.94 })
    .stroke({ width: 1.5, color: scenario.accent, alpha: 0.5 });
  card
    .roundRect(cardX + 3, cardY + 3, cardW - 6, cardH - 6, 14)
    .stroke({ width: 1, color: 0xffffff, alpha: 0.06 });
  card
    .roundRect(cardX + 6, cardY + 6, cardW - 12, Math.min(104, cardH * 0.42), 12)
    .fill({ color: scenario.accent, alpha: 0.08 });
  overlayLayer.addChild(card);

  const icon = makeText(scenario.icon, {
    fontSize: short ? 24 : compact ? 34 : 46,
    align: 'center',
  });
  icon.anchor.set(0.5, 0);
  icon.position.set(app.screen.width / 2, cardY + (short ? 6 : 14));
  overlayLayer.addChild(icon);

  const name = makeText(scenarioName(scenario), {
    fontFamily: 'Orbitron, Arial',
    fontSize: short ? 13 : compact ? 15 : 20,
    fill: scenario.accent,
    fontWeight: 'bold',
    align: 'center',
    dropShadow: { color: 0x000000, alpha: 0.7, blur: 6, distance: 2, angle: Math.PI / 2 },
  });
  name.anchor.set(0.5, 0);
  name.position.set(app.screen.width / 2, cardY + (short ? 34 : compact ? 54 : 68));
  overlayLayer.addChild(name);

  const tagline = makeText(scenarioTagline(scenario), {
    fontSize: short ? 9 : compact ? 11 : 13,
    fill: 0xf1f5ff,
    align: 'center',
    wordWrap: true,
    wordWrapWidth: cardW - 40,
  });
  tagline.anchor.set(0.5, 0);
  tagline.position.set(app.screen.width / 2, cardY + (short ? (tightCard ? 46 : 52) : compact ? 78 : 98));
  overlayLayer.addChild(tagline);

  const description = makeText(scenarioDescription(scenario), {
    fontSize: short ? 9 : compact ? 10 : 12,
    fill: 0xaeb8d0,
    align: 'center',
    wordWrap: true,
    wordWrapWidth: cardW - 48,
  });
  description.anchor.set(0.5, 0);
  description.position.set(app.screen.width / 2, cardY + (short ? (tightCard ? 58 : 66) : compact ? 100 : 124));
  overlayLayer.addChild(description);

  const rules = [
    t('scene.overlay.daily.ruleGoal', { limit: scenario.passLimit }),
    scenario.timeLimit ? `⏱ ${scenario.timeLimit}s` : t('scene.overlay.daily.ruleFreeTime'),
    scenario.chaosLevel > 0 ? t('scene.overlay.daily.ruleChaos', { level: scenario.chaosLevel }) : t('scene.overlay.daily.ruleNoChaos'),
    scenario.allowJokers ? t('scene.overlay.daily.ruleJokersOn') : t('scene.overlay.daily.ruleJokersOff'),
    `🪙 +${scenario.coinBonus}`,
  ];
  const chipWidth = (cardW - 32) / Math.min(rules.length, 3);
  rules.forEach((rule, index) => {
    const row = Math.floor(index / 3);
    const chip = makeText(rule, {
      fontSize: compact ? 9 : 11,
      fill: 0xd6def2,
      align: 'center',
      wordWrap: true,
      wordWrapWidth: chipWidth - 4,
    });
    chip.anchor.set(0.5, 0);
    chip.position.set(
      cardX + 16 + (index % 3) * chipWidth + chipWidth / 2,
      cardY + cardH - (compact ? 64 : 74) + row * (compact ? 18 : 22)
    );
    overlayLayer.addChild(chip);
  });

  const statusLine = record
    ? record.passed
      ? t('scene.overlay.daily.bestDone', { stars: formatStars(record.stars) })
      : t('scene.overlay.daily.bestNotDone', { stars: formatStars(record.stars) })
    : t('scene.overlay.daily.notPlayed');
  const recordText = makeText(
    t('scene.overlay.daily.recordLine', {
      status: statusLine,
      streak: dailyStore.streak,
      wins: dailyStore.wins,
      freezes: dailyStore.freezes,
      max: STREAK_FREEZE_MAX,
    }),
    { fontSize: compact ? 9 : 11, fill: 0x9fb0d0, align: 'center', wordWrap: true, wordWrapWidth: cardW - 24 }
  );
  recordText.anchor.set(0.5, 0);
  recordText.position.set(app.screen.width / 2, cardY + cardH - (compact ? 32 : 38));
  overlayLayer.addChild(recordText);

  const start = new UIButton(
    record ? t('scene.overlay.daily.playAgain') : t('scene.overlay.daily.playToday'),
    () => launchGame(1, { daily: true }),
    {
      width: Math.min(220, width - 48),
      height: 44,
      fontSize: compact ? 12 : 14,
      fill: 0x1e3c57,
      stroke: scenario.accent,
      glow: scenario.accent,
      textColor: 0xffffff,
    }
  );
  start.position.set((app.screen.width - start.width) / 2, y + height - 54);
  overlayLayer.addChild(start);

  // Streak freeze: bridges missed days so a long run survives an absence.
  const freezeMsg = makeText('', {
    fontSize: compact ? 10 : 11,
    fill: 0x9fe8ff,
    align: 'center',
    wordWrap: true,
    wordWrapWidth: width - 48,
  });
  freezeMsg.anchor.set(0.5, 0);
  freezeMsg.position.set(app.screen.width / 2, y + height - 132);
  overlayLayer.addChild(freezeMsg);

  const freezeFull = dailyStore.freezes >= STREAK_FREEZE_MAX;
  const freezeButton = new UIButton(
    freezeFull
      ? t('scene.overlay.daily.freezeFullLabel', { freezes: dailyStore.freezes, max: STREAK_FREEZE_MAX })
      : t('scene.overlay.daily.freezeBuyLabel', { freezes: dailyStore.freezes, max: STREAK_FREEZE_MAX, price: STREAK_FREEZE_PRICE }),
    () => {
      if (freezeFull) {
        freezeMsg.text = t('scene.overlay.daily.freezeFullMsg');
        return;
      }
      if (dailyStore.streak < 3) {
        freezeMsg.text = t('scene.overlay.daily.freezeLockedMsg');
        sfx.invalid();
        return;
      }
      if (economyStore.coins < STREAK_FREEZE_PRICE) {
        freezeMsg.text = t('scene.overlay.daily.freezeNeedCoins', { price: STREAK_FREEZE_PRICE, coins: economyStore.coins });
        sfx.invalid();
        return;
      }
      if (economyStore.spendCoins(STREAK_FREEZE_PRICE) && dailyStore.addFreezePurchase()) {
        analyticsQueue.track('streak_freeze_bought', { stock: dailyStore.freezes });
        markLocalDataChanged();
        sfx.joker();
        renderOverlay();
      }
    },
    {
      width: Math.min(300, width - 48),
      height: 38,
      fontSize: compact ? 11 : 12,
      fill: freezeFull ? 0x1b2444 : 0x1e3a4a,
      stroke: 0x9fe8ff,
    }
  );
  if (freezeFull) freezeButton.setEnabled(false);
  freezeButton.position.set((app.screen.width - freezeButton.widthValuePx) / 2, y + height - 108);
  overlayLayer.addChild(freezeButton);
}

function renderMapOverlay(): void {
  const { width, height, x, y } = overlayFrame(t('scene.overlay.map.title'), true);
  const compact = isCompact();
  const seasonCount = SEASON_KEYS.length;
  selectedSeasonIndex = Math.max(0, Math.min(seasonCount - 1, selectedSeasonIndex));
  const seasonKey = SEASON_KEYS[selectedSeasonIndex];
  const season = SEASONS[seasonKey];

  const seasonInfo = makeText(
    `${season.emoji} ${getSeasonName(season.key)}   ·   ${getSeasonDescription(season.key)}\n"${getSeasonSlogan(season.key)}"`,
    {
      fontSize: compact ? 9 : 12,
      fill: 0xaeb8d0,
      align: 'center',
      wordWrap: true,
      wordWrapWidth: width - 40,
      lineHeight: compact ? 12 : 16,
    }
  );
  seasonInfo.anchor.set(0.5, 0);
  seasonInfo.position.set(app.screen.width / 2, y + 38);
  overlayLayer.addChild(seasonInfo);

  const tabGap = 5;
  const tabCols = width < 560 ? 4 : seasonCount;
  const tabRows = Math.ceil(seasonCount / tabCols);
  const tabWidth = (width - 40 - tabGap * (tabCols - 1)) / tabCols;
  const tabHeight = 30;
  const tabY = y + (compact ? 78 : 84);

  SEASON_KEYS.forEach((key, index) => {
    const active = selectedSeasonIndex === index;
    const info = SEASONS[key];
    const button = new UIButton(`${info.emoji} S${index + 1}`, () => {
      selectedSeasonIndex = index;
      renderOverlay();
    }, {
      width: tabWidth,
      height: tabHeight,
      fontSize: compact ? 9 : 11,
      fill: active ? 0x2a4d7a : 0x1b2444,
      stroke: active ? 0x7ef9e4 : 0x3d5a8a,
    });
    button.position.set(
      x + 20 + (index % tabCols) * (tabWidth + tabGap),
      tabY + Math.floor(index / tabCols) * (tabHeight + tabGap)
    );
    overlayLayer.addChild(button);
  });

  const cols = height < 440
    ? (width < 460 ? 4 : 6)
    : width < 420 ? 3 : width < 560 ? 4 : 6;
  const rows = Math.ceil(CHAPTERS_PER_SEASON / cols);
  const gap = 6;
  const cellWidth = (width - 40 - gap * (cols - 1)) / cols;
  const gridTop = tabY + tabRows * (tabHeight + tabGap) + 6;
  const gridBottom = y + height - 54;
  const cellHeight = Math.max(30, Math.min(64, (gridBottom - gridTop - gap * (rows - 1)) / rows));

  for (let i = 1; i <= CHAPTERS_PER_SEASON; i++) {
    const chapter = selectedSeasonIndex * CHAPTERS_PER_SEASON + i;
    const unlocked = progressStore.isUnlocked(chapter);
    const record = progressStore.getRecord(chapter);
    const label = unlocked ? `${i}\n${formatStars(record?.stars ?? 0)}` : `🔒 ${i}`;
    const button = new UIButton(label, () => {
      launchGame(chapter);
    }, {
      width: cellWidth,
      height: cellHeight,
      fontSize: compact ? 10 : 12,
      fill: chapter === currentChapter ? 0x2a4d7a : 0x1b2444,
      stroke: chapter === currentChapter ? 0x7ef9e4 : 0x3d5a8a,
    });
    button.setEnabled(unlocked);
    button.position.set(
      x + 20 + ((i - 1) % cols) * (cellWidth + gap),
      gridTop + Math.floor((i - 1) / cols) * (cellHeight + gap)
    );
    overlayLayer.addChild(button);
  }

  const summary = makeText(
    t('scene.overlay.map.summary', { stars: progressStore.totalStars(), total: TOTAL_CHAPTERS * 3, unlocked: progressStore.unlockedChapter }),
    { fontSize: compact ? 10 : 12, fill: 0xaeb8d0, align: 'center' }
  );
  summary.anchor.set(0.5, 1);
  summary.position.set(app.screen.width / 2, y + height - 12);
  overlayLayer.addChild(summary);
}

function buyJoker(type: Joker['type']): void {
  const price = JOKER_PRICES[type];
  if (!economyStore.spendCoins(price)) {
    showToast(t('scene.toast.notEnoughCoins'), 0xffaa66);
    return;
  }
  economyStore.addJoker(type, 1);
  statsStore.bump('coinsSpent', price);
  statsStore.bump('shopPurchases');
  analyticsQueue.track('shop_purchase', { type, price });
  markLocalDataChanged();
  jokerDeck.setAvailable(type, true);
  showToast(t('scene.toast.jokerAdded'), 0x7cf57c);
  refreshHud();
  if (currentOverlay === 'shop') renderOverlay();
}

function renderShopOverlay(): void {
  const { width, height, x, y } = overlayFrame(t('scene.overlay.shop.title'), true);
  const compact = isCompact();

  const balance = makeText(`🪙 ${economyStore.coins}`, {
    fontFamily: 'Orbitron, Arial',
    fontSize: compact ? 13 : 16,
    fill: 0xffd166,
  });
  balance.position.set(x + 20, y + 50);
  overlayLayer.addChild(balance);

  const daily = new UIButton(t('scene.overlay.shop.dailyReward'), openDailyReward, {
    width: compact ? 130 : 170,
    height: 36,
    fontSize: compact ? 11 : 12,
    fill: 0x274b3f,
    stroke: 0x4ade80,
  });
  daily.setEnabled(economyStore.canClaimDailyReward());
  daily.position.set(x + width - (compact ? 150 : 190), y + 50);
  overlayLayer.addChild(daily);

  if (lastDailyMessage) {
    const note = makeText(lastDailyMessage, { fontSize: 10, fill: 0xaeb8d0 });
    note.position.set(x + 20, y + 80);
    overlayLayer.addChild(note);
  }

  const gridTop = y + (lastDailyMessage ? 100 : 86);
  const gridBottom = y + height - 20;
  const cols = compact ? 2 : 3;
  const rows = Math.ceil(DEFAULT_JOKERS.length / cols);
  const gap = 6;
  const cellW = (width - 40 - gap * (cols - 1)) / cols;
  const cellH = Math.max(30, Math.min(64, (gridBottom - gridTop - gap * (rows - 1)) / rows));

  DEFAULT_JOKERS.forEach((joker, index) => {
    const price = JOKER_PRICES[joker.type];
    const owned = economyStore.getInventory(joker.type);
    const compactLabel = `${joker.icon} ${joker.name}\n×${owned} · ${price}🪙`;
    const wideLabel = t('scene.overlay.shop.buyLabel', { icon: joker.icon, name: joker.name, owned, price });
    const buy = new UIButton(compact ? compactLabel : wideLabel, () => buyJoker(joker.type), {
      width: cellW,
      height: cellH,
      fontSize: shortCell(compact, cellH),
      fill: 0x274b3f,
      stroke: 0x4ade80,
      radius: 10,
    });
    buy.setEnabled(economyStore.coins >= price);
    buy.position.set(
      x + 20 + (index % cols) * (cellW + gap),
      gridTop + Math.floor(index / cols) * (cellH + gap)
    );
    overlayLayer.addChild(buy);
  });
}

function shortCell(compact: boolean, cellH: number): number {
  if (cellH < 38) return 9;
  if (compact) return 10;
  return 11;
}

function exportGameData(): void {
  try {
    const storage: Record<string, unknown> = {};
    for (const key of DATA_STORAGE_KEYS) {
      const raw = localStorage.getItem(key);
      if (raw === null) continue;
      try {
        storage[key] = JSON.parse(raw);
      } catch {
        storage[key] = raw;
      }
    }
    const payload = { app: 'solo-test', version: 1, exportedAt: new Date().toISOString(), storage };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'solo-test-veri.json';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    showToast(t('scene.toast.dataExported'), 0x7cf57c);
  } catch {
    showToast(t('scene.toast.dataExportFailed'), 0xffaa66);
  }
}

function importGameData(): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'application/json,.json';
  input.style.display = 'none';
  document.body.appendChild(input);
  input.onchange = async () => {
    const file = input.files?.[0];
    input.remove();
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as { storage?: Record<string, unknown> };
      const storage = parsed.storage ?? (parsed as Record<string, unknown>);
      if (!storage || typeof storage !== 'object') throw new Error(t('scene.toast.invalidFile'));
      let count = 0;
      for (const key of DATA_STORAGE_KEYS) {
        if (!(key in storage)) continue;
        const value = storage[key];
        localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
        count++;
      }
      if (count === 0) throw new Error(t('scene.toast.invalidFile'));
      showToast(t('scene.toast.dataImported', { count }), 0x7cf57c);
      window.setTimeout(() => window.location.reload(), 700);
    } catch {
      showToast(t('scene.toast.fileUnreadable'), 0xffaa66);
    }
  };
  input.click();
}

function resetGameData(): void {
  for (const key of DATA_STORAGE_KEYS) {
    try {
      localStorage.removeItem(key);
    } catch {
      // Continue removing the remaining keys.
    }
  }
  window.location.reload();
}

function achievementContext(): {
  totalStars: number;
  totalBestScore: number;
  playerLevel: number;
  dailyStreak: number;
  dailyWins: number;
} {
  return {
    totalStars: progressStore.totalStars(),
    totalBestScore: progressStore.totalBestScore(),
    playerLevel: progressStore.playerLevel,
    dailyStreak: dailyStore.streak,
    dailyWins: statsStore.snapshot().dailyWins,
  };
}

function renderAchievementsOverlay(): void {
  const { width, height, x, y } = overlayFrame(t('scene.overlay.achievements.title'), true);
  const compact = isCompact();
  evaluateAchievementsNow();
  const stats = statsStore.snapshot();
  const context = achievementContext();

  const subtitle = makeText(
    t('scene.overlay.achievements.subtitle', { size: achievementsStore.size, total: ACHIEVEMENTS.length }),
    { fontSize: compact ? 10 : 12, fill: 0x9fb0d0, align: 'center' }
  );
  subtitle.anchor.set(0.5, 0);
  subtitle.position.set(app.screen.width / 2, y + 42);
  overlayLayer.addChild(subtitle);

  const definitions = ACHIEVEMENTS.map(definition => {
    const progress = definition.progress(stats, context);
    const unlocked = achievementsStore.isUnlocked(definition.id);
    return {
      definition,
      unlocked,
      unlockedAt: achievementsStore.unlockedOn(definition.id),
      current: progress.current,
      target: progress.target,
      ratio: progress.target > 0 ? Math.min(1, progress.current / progress.target) : 0,
    };
  }).sort((a, b) => {
    if (a.unlocked !== b.unlocked) return a.unlocked ? -1 : 1;
    if (a.unlocked && b.unlocked) return (b.unlockedAt ?? 0) - (a.unlockedAt ?? 0);
    return b.ratio - a.ratio;
  });

  const listTop = y + (compact ? 64 : 72);
  const listBottom = y + height - (compact ? 16 : 22);
  const desiredRowH = compact ? 48 : 56;
  const visibleCount = Math.max(
    1,
    Math.min(definitions.length, Math.floor((listBottom - listTop) / desiredRowH))
  );
  const rowH = Math.min(desiredRowH, Math.max(34, (listBottom - listTop) / visibleCount));

  definitions.slice(0, visibleCount).forEach((item, index) => {
    const rowY = listTop + index * rowH;
    const row = new PIXI.Graphics();
    row
      .roundRect(x + 18, rowY + 2, width - 36, rowH - 6, 10)
      .fill({ color: item.unlocked ? 0x2a2110 : 0x101a34, alpha: 0.95 })
      .stroke({ width: 1, color: item.unlocked ? 0xffd166 : 0x2e4779, alpha: item.unlocked ? 0.7 : 0.5 });
    overlayLayer.addChild(row);

    const nameText = makeText(`${item.unlocked ? '✓' : item.definition.icon} ${t(item.definition.nameKey)}`, {
      fontFamily: 'Orbitron, Arial',
      fontSize: compact ? 11 : 12,
      fontWeight: 'bold',
      fill: item.unlocked ? 0xffd166 : 0xf4f7ff,
    });
    nameText.position.set(x + 32, rowY + 7);
    overlayLayer.addChild(nameText);
    fitLabel(nameText, width - 170);

    const descText = makeText(t(item.definition.descriptionKey), {
      fontSize: compact ? 9 : 10,
      fill: 0x9fb0d0,
      wordWrap: true,
      wordWrapWidth: Math.max(120, width - 190),
    });
    descText.position.set(x + 32, rowY + (compact ? 23 : 27));
    overlayLayer.addChild(descText);

    const rightText = makeText(
      item.unlocked && item.unlockedAt
        ? `✓ ${new Date(item.unlockedAt).toLocaleDateString(getLocale() === 'tr' ? 'tr-TR' : 'en-US')}`
        : `${formatPoints(item.current)} / ${formatPoints(item.target)}`,
      { fontSize: compact ? 9 : 10, fill: item.unlocked ? 0x7cf57c : 0xaeb8d0, align: 'right' }
    );
    rightText.anchor.set(1, 0);
    rightText.position.set(x + width - 30, rowY + 10);
    overlayLayer.addChild(rightText);

    if (!item.unlocked) {
      const barBg = new PIXI.Graphics()
        .roundRect(x + 32, rowY + rowH - 12, 140, 6, 3)
        .fill({ color: 0x1c2544, alpha: 0.95 });
      overlayLayer.addChild(barBg);
      if (item.ratio > 0) {
        const bar = new PIXI.Graphics()
          .roundRect(x + 32, rowY + rowH - 12, Math.max(6, 140 * item.ratio), 6, 3)
          .fill({ color: 0x7ef9e4, alpha: 0.9 });
        overlayLayer.addChild(bar);
      }
    }
  });
}

function renderMissionsOverlay(): void {
  const { width, height, x, y } = overlayFrame(t('scene.overlay.missions.title'), true);
  const compact = isCompact();
  const tight = height < 460;
  const options = missionOptions();
  const pad = compact ? 14 : 20;
  const contentW = width - pad * 2;

  // Three live tabs: daily missions, weekly missions, free season track.
  const tabY = y + (tight ? 46 : 52);
  const tabH = tight ? 34 : 38;
  const tabW = (contentW - 16) / 3;
  const makeTab = (label: string, tab: typeof missionsTab, activeFill: number, activeStroke: number) => {
    const btn = new UIButton(label, () => { missionsTab = tab; renderOverlay(); }, {
      width: tabW, height: tabH, fontSize: compact ? 11 : 12,
      fill: missionsTab === tab ? activeFill : 0x1b2444,
      stroke: missionsTab === tab ? activeStroke : 0x5574b8,
    });
    overlayLayer.addChild(btn);
    return btn;
  };
  makeTab(t('scene.overlay.missions.tabDaily'), 'daily', 0x274b3f, 0x4ade80).position.set(x + pad, tabY);
  makeTab(t('scene.overlay.missions.tabWeekly'), 'weekly', 0x4a3a1c, 0xffd166).position.set(x + pad + tabW + 8, tabY);
  makeTab(t('scene.overlay.missions.tabSeason'), 'season', 0x3b2f66, 0xa78bfa).position.set(x + pad + (tabW + 8) * 2, tabY);

  let cursorY = tabY + tabH + (tight ? 8 : 12);
  const rowH = tight ? 60 : compact ? 74 : 82;
  const rowGap = tight ? 6 : 10;
  const buttonW = compact ? 82 : 96;

  const renderRow = (def: MissionDef, claimable: boolean, claimed: boolean) => {
    const progress = missionsStore.rawProgress(def.period, def.metric);
    const complete = progress >= def.target;
    const card = new PIXI.Graphics();
    card
      .roundRect(x + pad + 2, cursorY + 3, contentW - 4, rowH - 3, 12)
      .fill({ color: 0x000000, alpha: 0.22 });
    card
      .roundRect(x + pad, cursorY, contentW, rowH, 12)
      .fill({ color: 0x0e1834, alpha: 0.97 })
      .stroke({ width: complete ? 2 : 1.2, color: complete ? 0x4ade80 : 0x3d5a8a, alpha: 0.95 });
    overlayLayer.addChild(card);

    const textW = contentW - buttonW - 28;
    const body = makeText(
      [
        `${def.icon} ${t(def.titleKey)}   🪙+${def.rewardCoins}`,
        t(def.descriptionKey),
        t('scene.overlay.missions.progressLine', {
          current: Math.min(progress, def.target),
          target: def.target,
          suffix: complete ? t('scene.overlay.missions.completedSuffix') : '',
        }),
      ].join('\n'),
      {
        fontSize: tight ? 10 : compact ? 11 : 12,
        fill: 0xf4f7ff,
        wordWrap: true,
        wordWrapWidth: textW,
        lineHeight: tight ? 13 : 16,
      }
    );
    body.position.set(x + pad + 12, cursorY + (tight ? 5 : 8));
    overlayLayer.addChild(body);

    const barW = textW;
    const barX = x + pad + 12;
    const barY = cursorY + rowH - (tight ? 12 : 14);
    const bar = new PIXI.Graphics();
    bar.roundRect(barX, barY, barW, tight ? 6 : 8, 4).fill({ color: 0x232c4a, alpha: 1 });
    const ratio = Math.max(0, Math.min(1, progress / def.target));
    if (ratio > 0) {
      bar.roundRect(barX, barY, Math.max(8, barW * ratio), tight ? 6 : 8, 4)
        .fill({ color: complete ? 0x4ade80 : 0x7ef9e4, alpha: 0.95 });
    }
    overlayLayer.addChild(bar);

    const action = new UIButton(
      claimed ? t('scene.overlay.missions.claimed') : claimable ? t('scene.overlay.missions.claim') : `🪙 ${def.rewardCoins}`,
      () => { if (claimable) claimMission(def); },
      {
        width: buttonW, height: tight ? 32 : 38, fontSize: compact ? 11 : 12,
        fill: claimable ? 0x224530 : 0x1b2444,
        stroke: claimable ? 0x4ade80 : 0x5574b8,
        glow: claimable ? 0x4ade80 : 0x000000,
      }
    );
    if (!claimable) action.setEnabled(false);
    action.position.set(x + pad + contentW - buttonW - 10, cursorY + (rowH - (tight ? 32 : 38)) / 2);
    overlayLayer.addChild(action);

    cursorY += rowH + rowGap;
  };

  if (missionsTab === 'season') {
    const totalStars = progressStore.totalStars();
    const reached = missionsStore.seasonTierReached(totalStars);
    const header = makeText(
      t('scene.overlay.missions.seasonHeader', { stars: totalStars, reached, count: SEASON_TIER_COUNT }),
      { fontSize: compact ? 11 : 12, fill: 0xd6def2, align: 'center', wordWrap: true, wordWrapWidth: contentW - 16 }
    );
    header.anchor.set(0.5, 0);
    header.position.set(app.screen.width / 2, cursorY);
    overlayLayer.addChild(header);
    cursorY += header.height + 8;

    const claimed = missionsStore.claimedSeasonTiers();
    const firstUnclaimed = Array.from({ length: SEASON_TIER_COUNT }, (_, i) => i + 1).find(t => !claimed.includes(t)) ?? SEASON_TIER_COUNT + 1;
    const startTier = Math.max(1, Math.min(firstUnclaimed - 1, SEASON_TIER_COUNT));
    const endTier = Math.min(SEASON_TIER_COUNT, startTier + 4);
    for (let tier = startTier; tier <= endTier; tier++) {
      const reward = seasonTierReward(tier);
      const requirement = seasonTierRequirement(tier);
      const unlocked = totalStars >= requirement;
      const isClaimed = claimed.includes(tier);
      const jokerDef = reward.joker ? DEFAULT_JOKERS.find(j => j.type === reward.joker) : undefined;
      const rewardText = `🪙+${reward.coins}${jokerDef ? ` · ${jokerDef.icon} ${jokerDef.name}` : ''}`;

      const card = new PIXI.Graphics();
      card
        .roundRect(x + pad + 2, cursorY + 3, contentW - 4, rowH - 3, 12)
        .fill({ color: 0x000000, alpha: 0.22 });
      card
        .roundRect(x + pad, cursorY, contentW, rowH, 12)
        .fill({ color: 0x0e1834, alpha: 0.97 })
        .stroke({ width: unlocked && !isClaimed ? 2 : 1.2, color: unlocked && !isClaimed ? 0xa78bfa : 0x3d5a8a, alpha: 0.95 });
      overlayLayer.addChild(card);

      const textW = contentW - buttonW - 28;
      const body = makeText(
        [
          t('scene.overlay.missions.tierLine', { tier, requirement }),
          unlocked ? (isClaimed ? t('scene.overlay.missions.tierClaimed') : t('scene.overlay.missions.tierReady', { reward: rewardText })) : t('scene.overlay.missions.tierLocked', { n: requirement - totalStars }),
          rewardText,
        ].join('\n'),
        {
          fontSize: tight ? 10 : compact ? 11 : 12,
          fill: 0xf4f7ff,
          wordWrap: true,
          wordWrapWidth: textW,
          lineHeight: tight ? 13 : 16,
        }
      );
      body.position.set(x + pad + 12, cursorY + (tight ? 5 : 8));
      overlayLayer.addChild(body);

      const progressRatio = Math.max(0, Math.min(1, totalStars / requirement));
      const barX = x + pad + 12;
      const barY = cursorY + rowH - (tight ? 12 : 14);
      const bar = new PIXI.Graphics();
      bar.roundRect(barX, barY, textW, tight ? 6 : 8, 4).fill({ color: 0x232c4a, alpha: 1 });
      if (progressRatio > 0) {
        bar.roundRect(barX, barY, Math.max(8, textW * progressRatio), tight ? 6 : 8, 4)
          .fill({ color: unlocked ? 0xa78bfa : 0x7ef9e4, alpha: 0.95 });
      }
      overlayLayer.addChild(bar);

      const claimable = unlocked && !isClaimed;
      const action = new UIButton(
        isClaimed ? t('scene.overlay.missions.claimed') : claimable ? t('scene.overlay.missions.claim') : `🔒 ⭐${requirement}`,
        () => { if (claimable) claimSeasonTier(tier); },
        {
          width: buttonW, height: tight ? 32 : 38, fontSize: compact ? 11 : 12,
          fill: claimable ? 0x3b2f66 : 0x1b2444,
          stroke: claimable ? 0xa78bfa : 0x5574b8,
          glow: claimable ? 0xa78bfa : 0x000000,
        }
      );
      if (!claimable) action.setEnabled(false);
      action.position.set(x + pad + contentW - buttonW - 10, cursorY + (rowH - (tight ? 32 : 38)) / 2);
      overlayLayer.addChild(action);

      cursorY += rowH + rowGap;
    }
    return;
  }

  const period: MissionPeriod = missionsTab === 'weekly' ? 'weekly' : 'daily';
  const defs = period === 'daily' ? getDailyMissions(localDateKey(), options) : getWeeklyMissions(undefined, options);
  for (const def of defs) {
    const claimed = missionsStore.isClaimed(period, def);
    const claimable = !claimed && missionsStore.isComplete(period, def);
    renderRow(def, claimable, claimed);
  }

  const claimedCount = missionsStore.claimedCount(period, options);
  const chestReady = missionsStore.canClaimChest(period, options);
  const chestClaimed = missionsStore.isChestClaimed(period);
  const chestReward = period === 'daily' ? DAILY_CHEST_REWARD : WEEKLY_CHEST_REWARD;
  const chestName = period === 'daily' ? t('scene.overlay.missions.chestDailyName') : t('scene.overlay.missions.chestWeeklyName');
  const chestText = makeText(
    chestClaimed
      ? period === 'daily'
        ? t('scene.overlay.missions.chestDailyClaimed')
        : t('scene.overlay.missions.chestWeeklyClaimed')
      : chestReady
        ? t('scene.overlay.missions.chestReady')
        : t('scene.overlay.missions.chestProgress', { name: chestName, claimed: claimedCount, reward: chestReward }),
    {
      fontSize: compact ? 11 : 12,
      fill: chestReady ? 0xffd166 : 0xaeb8d0,
      align: 'center',
      wordWrap: true,
      wordWrapWidth: contentW - (chestReady ? 150 : 16),
    }
  );
  chestText.anchor.set(0.5, 0);
  chestText.position.set(app.screen.width / 2 - (chestReady ? 60 : 0), cursorY + 4);
  overlayLayer.addChild(chestText);

  if (chestReady) {
    const chest = new UIButton(`🎁 +${chestReward}`, () => claimMissionChest(period), {
      width: 118, height: tight ? 34 : 40, fontSize: 12,
      fill: 0x4a3a1c, stroke: 0xffd166, glow: 0xffd166,
    });
    chest.position.set(x + width - pad - 128, cursorY);
    overlayLayer.addChild(chest);
  }
}

function renderSettingsOverlay(): void {
  const { width, height, x, y } = overlayFrame(t('scene.overlay.settings.title'), true);
  const { compact, short } = getMetrics();
  // Short (phone-landscape) panels are only ~370px tall: tighten the row
  // rhythm so all five toggles and three actions fit instead of spilling
  // off the bottom of the panel.
  let cursorY = y + (short ? 36 : compact ? 46 : 50);

  const toggleRow = (label: string, value: string, handler: () => void) => {
    const text = makeText(label, { fontSize: compact ? 12 : 13, fill: 0xf4f7ff });
    text.position.set(x + 20, cursorY + (short ? 7 : 9));
    overlayLayer.addChild(text);
    const button = new UIButton(value, handler, {
      width: 122, height: short ? 27 : 36, fontSize: compact ? 11 : 12,
    });
    button.position.set(x + width - 142, cursorY);
    overlayLayer.addChild(button);
    cursorY += short ? 29 : compact ? 40 : 42;
  };

  toggleRow(t('scene.overlay.settings.sound'), isSoundEnabled() ? t('scene.overlay.settings.onEmoji') : t('scene.overlay.settings.offEmoji'), () => {
    setSoundEnabled(!isSoundEnabled());
    if (isSoundEnabled()) sfx.click();
    renderOverlay();
  });
  toggleRow(t('scene.overlay.settings.music'), isMusicEnabled() ? t('scene.overlay.settings.onEmoji') : t('scene.overlay.settings.offEmoji'), () => {
    setMusicEnabled(!isMusicEnabled());
    if (isMusicEnabled()) sfx.click();
    renderOverlay();
  });
  const musicStyleLabels: Record<MusicStyle, string> = {
    auto: t('scene.overlay.settings.styleAuto'),
    calm: t('scene.overlay.settings.styleCalm'),
    balanced: t('scene.overlay.settings.styleBalanced'),
    exciting: t('scene.overlay.settings.styleExciting'),
  };
  const musicStyleOrder: MusicStyle[] = ['auto', 'calm', 'balanced', 'exciting'];
  toggleRow(t('scene.overlay.settings.musicStyle'), musicStyleLabels[getMusicStyle()], () => {
    const next = musicStyleOrder[(musicStyleOrder.indexOf(getMusicStyle()) + 1) % musicStyleOrder.length];
    setMusicStyle(next);
    sfx.click();
    renderOverlay();
  });
  toggleRow(t('scene.overlay.settings.language'), getLocale() === 'tr' ? 'Türkçe' : 'English', () => {
    setLocale(getLocale() === 'tr' ? 'en' : 'tr');
    document.title = t('scene.documentTitle');
    applyLayout(true);
    refreshHud();
  });
  const themeLabels: Record<BoardThemeId, string> = {
    neon: t('scene.overlay.settings.themeNeon'),
    marble: t('scene.overlay.settings.themeMarble'),
    wood: t('scene.overlay.settings.themeWood'),
  };
  toggleRow(t('scene.overlay.settings.theme'), themeLabels[getBoardTheme()], () => {
    const next = nextBoardTheme(getBoardTheme());
    setBoardTheme(next);
    setVisualTheme(next);
    sfx.click();
    applyLayout(true);
  });
  toggleRow(t('scene.overlay.settings.haptics'), isHapticsEnabled() ? t('common.on') : t('common.off'), () => {
    setHapticsEnabled(!isHapticsEnabled());
    renderOverlay();
  });

  // Daily reminder is native-only (local notifications); hidden on the web.
  if (supportsDailyReminder()) {
    toggleRow(
      t('scene.overlay.settings.reminder'),
      isReminderEnabled() ? t('scene.overlay.settings.onEmoji') : t('scene.overlay.settings.offEmoji'),
      async () => {
        const want = !isReminderEnabled();
        setReminderEnabled(want);
        sfx.click();
        if (want) {
          const granted = await syncDailyReminder(dailyPlayedToday(), true);
          if (!granted) {
            setReminderEnabled(false);
            showToast(t('scene.toast.reminderDenied'), 0xffaa66);
          }
        } else {
          await syncDailyReminder(false, false);
        }
        renderOverlay();
      }
    );
  }

  const cloud = getCloudStatus();
  toggleRow(
    t('scene.overlay.settings.cloud'),
    !cloud.configured
      ? t('scene.overlay.settings.cloudLocalMode')
      : cloud.signedIn
        ? `☁️ ${cloud.email?.split('@')[0] || t('scene.overlay.settings.cloudConnected')}`
        : t('scene.overlay.settings.cloudSignIn'),
    async () => {
      if (!cloud.configured) {
        showToast(t('scene.toast.cloudNotConfigured'), 0xffaa66);
        return;
      }
      sfx.click();
      if (cloud.signedIn) {
        const ok = await pushCloudState();
        showToast(ok ? t('scene.toast.cloudSynced') : t('scene.toast.cloudSyncFailed'), ok ? 0x7cf57c : 0xffaa66);
        renderOverlay();
        return;
      }
      try {
        const user = await signInWithGoogle();
        showToast(t('scene.toast.cloudWelcome', { name: user.name ?? user.email ?? '' }), 0x7cf57c);
      } catch (error) {
        const code = error instanceof CloudError ? error.code : 'failed';
        const detail = error instanceof CloudError ? error.message : '';
        if (code !== 'cancelled') {
          showToast(
            detail.includes('unauthorized-domain')
              ? t('scene.toast.cloudUnauthorizedDomain')
              : detail.includes('operation-not-allowed')
                ? t('scene.toast.cloudProviderDisabled')
                : detail.includes('network-request-failed')
                  ? t('scene.toast.cloudNetwork')
                  : code === 'network'
                    ? t('scene.toast.cloudSyncFailed')
                    : t('scene.toast.cloudSignInFailed'),
            0xffaa66
          );
        }
      }
      renderOverlay();
    }
  );

  const action = (label: string, handler: () => void, stroke = 0x5574b8) => {
    const buttonH = short ? 30 : compact ? 38 : 40;
    const button = new UIButton(label, handler, {
      width: width - 40, height: buttonH, fontSize: compact ? 11 : 12, stroke,
    });
    button.position.set(x + 20, cursorY);
    overlayLayer.addChild(button);
    cursorY += buttonH + (short ? 2 : 6);
  };

  if (cloud.signedIn && !short) {
    action(t('scene.overlay.settings.cloudSignOut'), () => {
      signOutCloud();
      sfx.click();
      renderOverlay();
    });
    action(
      cloudDeleteArmed
        ? t('scene.overlay.settings.cloudDeleteConfirm')
        : t('scene.overlay.settings.cloudDeleteAccount'),
      async () => {
        if (!cloudDeleteArmed) {
          cloudDeleteArmed = true;
          sfx.click();
          renderOverlay();
          return;
        }
        cloudDeleteArmed = false;
        try {
          await deleteCloudAccount();
          showToast(t('scene.toast.cloudDeleted'), 0x7cf57c);
        } catch (error) {
          console.warn('[cloud] account deletion failed:', error);
          showToast(t('scene.toast.cloudDeleteFailed'), 0xffaa66);
        }
        renderOverlay();
      },
      0xff7b7b
    );
  }
  action(t('scene.overlay.settings.exportData'), exportGameData);
  action(t('scene.overlay.settings.importData'), importGameData);
  action(
    settingsResetArmed ? t('scene.overlay.settings.resetConfirm') : t('scene.overlay.settings.resetAll'),
    () => {
      if (!settingsResetArmed) {
        settingsResetArmed = true;
        renderOverlay();
        return;
      }
      resetGameData();
    },
    0xff7b7b
  );

  if (cursorY < y + height - 64) {
    const note = makeText(
      t('scene.overlay.settings.dataNote'),
      {
        fontSize: compact ? 9 : 10,
        fill: 0x8f9cba,
        align: 'center',
        wordWrap: true,
        wordWrapWidth: width - 56,
        lineHeight: compact ? 12 : 14,
      }
    );
    note.anchor.set(0.5, 0);
    note.position.set(app.screen.width / 2, cursorY + 2);
    overlayLayer.addChild(note);
  }
}

function renderResultOverlay(): void {
  if (!lastLevelResult) return;
  const scenario = dailyMode ? dailyScenario : null;
  const { width, height, x, y } = overlayFrame(
    scenario
      ? lastLevelResult.passed
        ? t('scene.overlay.result.dailyPassed')
        : t('scene.overlay.result.dailyFailed')
      : lastLevelResult.passed
        ? t('scene.overlay.result.chapterPassed')
        : t('scene.overlay.result.chapterFailed'),
    false
  );
  const compact = isCompact();

  const stars = makeText(formatStars(lastLevelResult.stars), {
    fontFamily: 'Orbitron, Arial',
    fontSize: compact ? 34 : 46,
    fill: scenario ? scenario.accent : 0xffd166,
    align: 'center',
    dropShadow: { color: 0x000000, alpha: 0.7, blur: 8, distance: 3, angle: Math.PI / 2 },
  });
  stars.anchor.set(0.5, 0);
  stars.position.set(app.screen.width / 2, y + 60);
  overlayLayer.addChild(stars);

  const detail = makeText(
    scenario
      ? t('scene.overlay.result.detailDaily', { icon: scenario.icon, name: scenarioName(scenario), remaining: lastLevelResult.remaining, limit: currentConfig.passLimit })
      : t('scene.overlay.result.detail', { remaining: lastLevelResult.remaining, limit: currentConfig.passLimit }),
    { fontSize: compact ? 11 : 13, fill: 0xd6def2, align: 'center', wordWrap: true, wordWrapWidth: width - 40 }
  );
  detail.anchor.set(0.5, 0);
  detail.position.set(app.screen.width / 2, y + (compact ? 102 : 124));
  overlayLayer.addChild(detail);

  let breakdownY = detail.y + detail.height + 6;
  if (!lastLevelResult.passed && lastLevelResult.failReason) {
    const failText = makeText(lastLevelResult.failReason, {
      fontSize: compact ? 11 : 13,
      fill: 0xff9a76,
      fontWeight: 'bold',
      align: 'center',
      wordWrap: true,
      wordWrapWidth: width - 48,
    });
    failText.anchor.set(0.5, 0);
    failText.position.set(app.screen.width / 2, breakdownY);
    overlayLayer.addChild(failText);
    breakdownY = failText.y + failText.height + 6;
  }

  const score = lastLevelResult.score;
  const bonusTotal =
    score.remainingBonus + score.timeBonus + score.clearBonus + score.noJokerBonus;
  const penaltyTotal = score.undoPenalty + score.jokerPenalty;
  const breakdown = makeText(
    [
      t('scene.overlay.result.scoreLine', { total: formatPoints(score.total) }),
      t('scene.overlay.result.captureLine', { capture: formatPoints(score.capturePoints), combo: formatPoints(score.comboBonus), best: bestComboStreak }),
      t('scene.overlay.result.bonusLine', { bonus: formatPoints(bonusTotal), chaos: formatPoints(score.chaosBonus) }),
      t('scene.overlay.result.penaltyLine', {
        penalty: formatPoints(penaltyTotal),
        xp: lastLevelResult.xpGain > 0
          ? t('scene.overlay.result.xpSuffix', { xp: lastLevelResult.xpGain }) + (lastLevelResult.leveledUp ? t('scene.overlay.result.levelSuffixPlain') : '')
          : '',
      }),
    ].join('\n'),
    {
      fontSize: compact ? 10 : 12,
      fill: 0xd6def2,
      align: 'center',
      lineHeight: compact ? 13 : 16,
    }
  );
  breakdown.anchor.set(0.5, 0);
  breakdown.position.set(app.screen.width / 2, breakdownY);
  overlayLayer.addChild(breakdown);

  const reward = makeText(
    scenario
      ? lastLevelResult.passed
        ? dailyRewardEarned > 0
          ? t('scene.overlay.result.dailyRewardEarned', { n: dailyRewardEarned })
          : t('scene.overlay.result.dailyRewardTaken')
        : t('scene.overlay.result.dailyWaiting')
      : lastLevelResult.passed
        ? lastLevelResult.earnedCoins > 0
          ? t('scene.overlay.result.coinsAdded', {
              n: lastLevelResult.earnedCoins,
              note: currentChapter === 12 ? t('scene.overlay.result.jokerSeasonNoteSuffix') : '',
            })
          : currentChapter === 12
            ? t('scene.overlay.result.jokerSeasonNote')
            : t('scene.overlay.result.chapterRewardTaken')
        : t('scene.overlay.result.chapterFailedPrompt'),
    {
      fontSize: compact ? 11 : 13,
      fill: scenario && lastLevelResult.passed ? scenario.accent : 0xaeb8d0,
      align: 'center',
      wordWrap: true,
      wordWrapWidth: width - 48,
    }
  );
  reward.anchor.set(0.5, 0);
  reward.position.set(app.screen.width / 2, breakdown.y + breakdown.height + 8);
  overlayLayer.addChild(reward);

  if (!lastLevelResult.passed && height >= 350) {
    const watchSolution = new UIButton(`👁 ${t('scene.solution.showOnResult')}`, () => {
      closeOverlayForce();
      startSolutionPlayback(true);
    }, {
      width: Math.min(240, width - 48), height: 40, fontSize: compact ? 11 : 12,
      fill: 0x1c2a1c, stroke: 0x7ef9e4, textColor: 0xd8ffe9,
    });
    watchSolution.position.set((app.screen.width - watchSolution.widthValuePx) / 2, y + height - 106);
    overlayLayer.addChild(watchSolution);
  }

  const buttonY = y + height - 58;
  const actions: UIButton[] = [];

  actions.push(new UIButton(`🏠 ${t('common.menu')}`, openMenu, {
    width: 100, height: 44, fontSize: compact ? 10 : 12,
    fill: 0x2c2a52, stroke: 0x8f8ad0,
  }));

  actions.push(new UIButton(compact ? '📤' : t('scene.overlay.result.share'), () => {
    void (async () => {
      if (!lastLevelResult) return;
      const season = SEASONS[getSeasonKey(currentChapter)];
      try {
        const outcome = await shareResultCard({
          playerName: profileStore.displayName,
          modeLabel: scenario
            ? `${scenario.icon} ${scenarioName(scenario)}`
            : t('scene.overlay.result.shareChapterLine', { n: currentChapter, season: season ? getSeasonName(season.key) : '' }),
          passed: lastLevelResult.passed,
          stars: lastLevelResult.stars,
          remaining: lastLevelResult.remaining,
          passLimit: currentConfig.passLimit,
          score: lastLevelResult.score.total,
          bestCombo: bestComboStreak,
          slogan: scenario ? scenarioTagline(scenario) : getChapterSlogan(currentChapter),
        });
        analyticsQueue.track('result_shared', { outcome, daily: Boolean(scenario) });
        setStatus(
          outcome === 'shared'
            ? t('scene.status.shareShared')
            : outcome === 'downloaded'
              ? t('scene.status.shareDownloaded')
              : t('scene.status.shareCancelled'),
          0x7cf57c
        );
      } catch {
        showToast(t('scene.toast.shareFailed'), 0xff8888);
      }
    })();
  }, {
    width: 100, height: 44, fontSize: compact ? 13 : 12,
    fill: 0x1e3a4a, stroke: 0x9fe8ff, glow: 0x9fe8ff,
  }));

  if (scenario) {
    actions.push(new UIButton(t('scene.overlay.result.dailyBtn'), () => {
      closeOverlayForce();
      currentOverlay = 'daily';
      renderOverlay();
    }, {
      width: 100, height: 44, fontSize: compact ? 10 : 13,
      stroke: scenario.accent, glow: scenario.accent,
    }));
    actions.push(new UIButton(t('scene.overlay.result.retryBtn'), restartLevel, {
      width: 100, height: 44, fontSize: compact ? 10 : 13,
    }));
    actions.push(new UIButton(t('scene.overlay.result.mainGame'), exitDaily, {
      width: 100, height: 44, fontSize: compact ? 10 : 13,
      fill: 0x274b3f, stroke: 0x4ade80,
    }));
    if (duelDateKey) {
      actions.push(new UIButton(`⚔️ ${t('scene.overlay.result.duelShare')}`, () => {
        const url = duelShareUrl(lastLevelResult?.score.total ?? 0);
        void (async () => {
          try {
            if (navigator.share) {
              await navigator.share({ title: document.title, text: t('scene.overlay.result.duelShareText'), url });
            } else {
              await navigator.clipboard.writeText(url);
              showToast(t('scene.toast.duelLinkCopied'), 0x7cf57c);
            }
          } catch {
            // User cancelled the share sheet or clipboard is unavailable.
          }
        })();
      }, {
        width: 100, height: 44, fontSize: compact ? 10 : 13,
        fill: 0x4a2c1c, stroke: 0xffd166, glow: 0xffd166,
      }));
    }
  } else {
    actions.push(new UIButton(`🗺️ ${t('common.map')}`, () => {
      closeOverlayForce();
      currentOverlay = 'map';
      renderOverlay();
    }, { width: 100, height: 44, fontSize: compact ? 10 : 13 }));

    actions.push(new UIButton(t('scene.overlay.result.retryBtn'), restartLevel, {
      width: 100, height: 44, fontSize: compact ? 10 : 13,
    }));

    if (lastLevelResult.passed && currentChapter < TOTAL_CHAPTERS) {
      actions.push(new UIButton(`${t('common.next')} →`, () => {
        closeOverlayForce();
        startLevel(currentChapter + 1);
      }, {
        width: 100, height: 44, fontSize: compact ? 10 : 13,
        fill: 0x274b3f, stroke: 0x4ade80,
      }));
    } else if (lastLevelResult.passed) {
      actions.push(new UIButton(t('scene.overlay.result.finished'), () => {
        closeOverlayForce();
        currentOverlay = 'map';
        renderOverlay();
      }, { width: 100, height: 44, fontSize: compact ? 10 : 13 }));
    }
  }

  const gap = 6;
  const buttonWidth = Math.min(150, (width - 40 - gap * (actions.length - 1)) / actions.length);
  actions.forEach(action => action.setSize(buttonWidth, 44));
  const totalWidth = actions.length * buttonWidth + (actions.length - 1) * gap;
  let bx = (app.screen.width - totalWidth) / 2;
  for (const action of actions) {
    action.position.set(bx, buttonY);
    overlayLayer.addChild(action);
    bx += buttonWidth + gap;
  }
}

function closeOverlayForce(): void {
  settingsResetArmed = false;
  cloudDeleteArmed = false;
  disposeJokerDemo();
  jokerInfoJoker = null;
  currentOverlay = 'none';
  clearContainer(overlayLayer);
}

function openDailyReward(): void {
  const result = economyStore.claimDailyReward();
  lastDailyMessage = result.message;
  showToast(result.message, result.ok ? 0x7cf57c : 0xffaa66);
  refreshHud();
  if (currentOverlay === 'shop') renderOverlay();
}

function showToast(message: string, color = 0xffffff): void {
  if (!app) return;
  if (!toastText) {
    toastText = makeText('', {
      fontSize: 13,
      fill: 0xffffff,
      align: 'center',
      wordWrap: true,
      wordWrapWidth: 300,
    });
    toastText.anchor.set(0.5, 0);
    app.stage.addChild(toastText);
  }
  toastText.text = message;
  toastText.style.fill = color;
  toastText.alpha = 1;
  toastText.style.wordWrapWidth = Math.max(180, app.screen.width - 40);
  toastText.position.set(app.screen.width / 2, 10);
  toastUntil = performance.now() + 2200;
}

function announceEffect(
  icon: string,
  title: string,
  detail: string,
  color = 0xffd166,
  life = 1700,
  delay = 0
): void {
  if (!app) return;
  const compact = isCompact();
  const width = Math.min(app.screen.width - 24, compact ? 320 : 430);
  const born = performance.now() + delay;
  lastAnnouncement = { icon, title, detail, at: born, life };
  const titleText = makeText(`${icon} ${title}`, {
    fontFamily: 'Orbitron, Arial',
    fontSize: compact ? 14 : 17,
    fontWeight: 'bold',
    fill: color,
    align: 'center',
  });
  const bodyText = makeText(detail, {
    fontSize: compact ? 10 : 12,
    fill: 0xf4f7ff,
    align: 'center',
    wordWrap: true,
    wordWrapWidth: width - 26,
    lineHeight: compact ? 13 : 15,
  });
  titleText.anchor.set(0.5, 0);
  bodyText.anchor.set(0.5, 0);
  titleText.position.set(0, -heightFor() / 2 + 9);
  bodyText.position.set(0, titleText.y + titleText.height + 4);

  function heightFor(): number {
    return titleText.height + bodyText.height + 24;
  }

  const panel = new PIXI.Graphics()
    .roundRect(-width / 2, -heightFor() / 2, width, heightFor(), 15)
    .fill({ color: 0x0a1022, alpha: 0.94 })
    .stroke({ width: 1.6, color, alpha: 0.92 });
  const container = new PIXI.Container();
  container.addChild(panel, titleText, bodyText);
  const bannerHeight = heightFor();
  const bannerY = Math.min(
    app.screen.height - bannerHeight / 2 - 16,
    Math.max(safeInsets.top + bannerHeight / 2 + 16, app.screen.height * 0.4)
  );
  container.position.set(app.screen.width / 2, bannerY);
  if (delay > 0) container.alpha = 0;
  effectLayer.addChild(container);

  effects.push({
    display: container,
    born,
    life,
    update: t => {
      const appear = Math.min(1, t / 0.12);
      const fade = t > 0.78 ? 1 - (t - 0.78) / 0.22 : 1;
      container.alpha = Math.max(0, Math.min(appear, fade));
      container.scale.set(0.94 + 0.06 * Math.min(1, t / 0.16));
    },
  });
}

function tileStateSnapshot(): Map<string, 'peg' | 'hole'> {
  const snapshot = new Map<string, 'peg' | 'hole'>();
  if (!board) return snapshot;
  for (const tile of board.tiles) {
    snapshot.set(`${tile.position.x},${tile.position.y}`, tile.type === 'peg' ? 'peg' : 'hole');
  }
  return snapshot;
}

/** Restore every tile type from a snapshot (used to rewind a blocked chaos). */
function restoreTilesFrom(snapshot: Map<string, 'peg' | 'hole'>): void {
  if (!board) return;
  for (const tile of board.tiles) {
    const type = snapshot.get(`${tile.position.x},${tile.position.y}`);
    if (type) tile.type = type;
    tile.isSelected = false;
  }
  selectedTile = null;
  // History snapshots no longer match the rewound tiles; restart undo here.
  board.rebaseHistory();
}

function cellCenter(position: { x: number; y: number }): { x: number; y: number } {
  const { startX, startY, step, tileSize } = getMetrics();
  return {
    x: startX + position.x * step + tileSize / 2,
    y: startY + position.y * step + tileSize / 2,
  };
}

function changedTilePositions(before: Map<string, 'peg' | 'hole'>): {
  removed: Array<{ x: number; y: number }>;
  added: Array<{ x: number; y: number }>;
} {
  const removed: Array<{ x: number; y: number }> = [];
  const added: Array<{ x: number; y: number }> = [];
  if (!board) return { removed, added };
  for (const tile of board.tiles) {
    const was = before.get(`${tile.position.x},${tile.position.y}`);
    if (!was || was === tile.type) continue;
    if (was === 'peg') removed.push({ x: tile.position.x, y: tile.position.y });
    else added.push({ x: tile.position.x, y: tile.position.y });
  }
  return { removed, added };
}

function makeMovingPeg(x: number, y: number, color: number, pegTint?: number): PIXI.Container {
  const { tileSize } = getMetrics();
  const radius = tileSize * 0.32;
  const group = new PIXI.Container();
  group.position.set(x, y);

  const glow = new PIXI.Sprite(visuals.ring);
  glow.anchor.set(0.5);
  glow.width = radius * 3.4;
  glow.height = radius * 3.4;
  glow.tint = color;
  glow.alpha = 0.75;
  glow.blendMode = 'add';
  group.addChild(glow);

  const peg = new PIXI.Sprite(visuals.peg);
  peg.anchor.set(0.5);
  peg.width = radius * 2.08;
  peg.height = radius * 2.08;
  if (pegTint !== undefined) peg.tint = pegTint;
  group.addChild(peg);
  return group;
}

/** How a flying peg travels: a high arc, a straight slide, an attraction pull, or a portal hop. */
export type PegFlightKind = 'arc' | 'straight' | 'attract' | 'teleport';

/** A peg visibly flies (with a trail) from one cell to another. */
export function animatePegFlight(
  from: { x: number; y: number },
  to: { x: number; y: number },
  color = 0xffd166,
  life = 560,
  delay = 0,
  kind: PegFlightKind = 'arc'
): void {
  if (!app || !board) return;
  const start = cellCenter(from);
  const end = cellCenter(to);
  const key = keyOf(to);
  const now = performance.now();
  inFlightPegCells.set(key, now + delay + life + 60);

  const group = makeMovingPeg(start.x, start.y, color);
  group.alpha = delay > 0 ? 0 : 1;
  effectLayer.addChild(group);
  const distance = Math.hypot(end.x - start.x, end.y - start.y);
  let trailStep = -1;
  let landed = false;

  effects.push({
    display: group,
    born: now + delay,
    life,
    update: t => {
      if (t < 0) {
        group.alpha = 0;
        return;
      }
      group.alpha = 1;
      const clamped = Math.min(1, t);
      let ease: number;
      let arc: number;
      if (kind === 'straight') {
        ease = clamped < 0.5 ? 2 * clamped * clamped : 1 - Math.pow(-2 * clamped + 2, 2) / 2;
        arc = 0;
        group.rotation = 0;
        group.scale.set(1 + Math.sin(Math.PI * clamped) * 0.08);
      } else if (kind === 'attract') {
        ease = clamped * clamped;
        arc = 0;
        group.rotation = 0;
        group.scale.set(1 + clamped * 0.18);
      } else if (kind === 'teleport') {
        ease = clamped;
        arc = Math.sin(Math.PI * clamped) * Math.min(28, distance * 0.12);
        group.rotation = clamped * Math.PI * 4;
        const pinch = clamped < 0.5 ? 1 - clamped * 1.6 : 0.2 + (clamped - 0.5) * 1.7;
        group.scale.set(Math.max(0.15, pinch));
      } else {
        ease = clamped < 0.5 ? 2 * clamped * clamped : 1 - Math.pow(-2 * clamped + 2, 2) / 2;
        arc = Math.sin(Math.PI * clamped) * Math.min(90, distance * 0.3);
        group.rotation = (clamped - 0.5) * 0.4;
        group.scale.set(0.92 + Math.sin(Math.PI * clamped) * 0.22);
      }
      const x = start.x + (end.x - start.x) * ease;
      const y = start.y + (end.y - start.y) * ease - arc;
      group.position.set(x, y);

      const step = Math.floor(t * 7);
      if (step !== trailStep && t > 0 && t < 1) {
        trailStep = step;
        spawnBurst(x, y, color);
      }
      if (t >= 1 && !landed) {
        landed = true;
        inFlightPegCells.delete(key);
        spawnBurst(end.x, end.y, color);
        drawBoard();
      }
    },
  });
}

/** How a removed peg leaves: shrink away, explode, implode into a hole, drift like a ghost, get swept aside, or spin into a portal. */
export type PegVanishKind = 'generic' | 'explode' | 'implode' | 'ghost' | 'sweep' | 'portal';

function animatePegVanish(
  position: { x: number; y: number },
  color: number,
  delay = 0,
  kind: PegVanishKind = 'generic'
): void {
  if (!app || !board) return;
  const center = cellCenter(position);
  // Ghost/portal pegs turn pale and translucent instead of staying solid gold.
  const pegTint = kind === 'ghost' ? 0xeaf4ff : kind === 'portal' ? 0xd9c4ff : undefined;
  const group = makeMovingPeg(center.x, center.y, color, pegTint);
  const glowSprite = group.children[0] as PIXI.Sprite | undefined;
  group.alpha = delay > 0 ? 0 : 1;
  effectLayer.addChild(group);
  let exploded = false;
  // Each exit gets the time its story needs: a ghost fades slowly, a bomb pops.
  const life =
    kind === 'ghost'
      ? 1180
      : kind === 'implode'
        ? 820
        : kind === 'explode'
          ? 620
          : kind === 'sweep'
            ? 620
            : kind === 'portal'
              ? 500
              : 440;
  effects.push({
    display: group,
    born: performance.now() + delay,
    life,
    update: t => {
      if (t < 0) {
        group.alpha = 0;
        return;
      }
      const clamped = Math.min(1, t);
      if (kind === 'explode') {
        group.position.set(center.x, center.y);
        group.rotation = 0.8 * clamped;
        group.scale.set(clamped < 0.2 ? 1 + clamped * 1.3 : Math.max(0.08, 1.26 - (clamped - 0.2) * 1.55));
        group.alpha = 1 - clamped * clamped;
        if (clamped > 0.25 && !exploded) {
          exploded = true;
          spawnBurst(center.x, center.y, color);
          spawnBurst(center.x, center.y, 0xffffff);
        }
      } else if (kind === 'implode') {
        group.position.set(center.x, center.y);
        group.rotation = -3.4 * clamped;
        group.scale.set(Math.max(0.05, 1 - Math.pow(clamped, 1.5) * 0.95));
        group.alpha = 1 - clamped * 0.4;
        if (glowSprite) glowSprite.alpha = 0.75 * (1 - clamped) + 0.2;
      } else if (kind === 'ghost') {
        // Slow, wobbling drift upward while the peg turns translucent.
        const easeOut = 1 - Math.pow(1 - clamped, 2);
        group.position.set(
          center.x + Math.sin(clamped * 6) * 7 * clamped,
          center.y - 52 * easeOut
        );
        group.rotation = 0.28 * Math.sin(clamped * 5);
        group.scale.set(1 - clamped * 0.12);
        group.alpha = Math.pow(1 - clamped, 1.6) * 0.96;
        if (glowSprite) glowSprite.alpha = 0.35 + 0.45 * Math.sin(Math.PI * clamped);
      } else if (kind === 'portal') {
        group.position.set(center.x, center.y - 10 * clamped);
        group.rotation = clamped * Math.PI * 4.5;
        group.scale.set(Math.max(0.05, 1 - Math.pow(clamped, 1.6) * 0.95));
        group.alpha = 1 - clamped * clamped;
        if (glowSprite) glowSprite.alpha = 0.75 + 0.25 * Math.sin(clamped * 12);
      } else if (kind === 'sweep') {
        group.position.set(center.x + 72 * clamped, center.y + 10 * clamped);
        group.rotation = 0.45 * clamped;
        group.scale.set(1 - clamped * 0.3);
        group.alpha = 1 - clamped;
      } else {
        group.position.set(center.x, center.y - 22 * clamped);
        group.rotation = 0.5 * clamped;
        group.scale.set(Math.max(0.12, 1 - 0.85 * clamped));
        group.alpha = 1 - clamped * clamped;
      }
    },
  });
}

function animatePegAppear(
  position: { x: number; y: number },
  color: number,
  delay = 0,
  kind: 'pop' | 'swirl' = 'pop'
): void {
  if (!app || !board) return;
  const center = cellCenter(position);
  const key = keyOf(position);
  const life = kind === 'swirl' ? 540 : 420;
  inFlightPegCells.set(key, performance.now() + delay + life + 60);
  const group = makeMovingPeg(center.x, center.y, color);
  group.alpha = delay > 0 ? 0 : 1;
  group.scale.set(0.1);
  effectLayer.addChild(group);
  let landed = false;
  effects.push({
    display: group,
    born: performance.now() + delay,
    life,
    update: t => {
      if (t < 0) {
        group.alpha = 0;
        return;
      }
      group.alpha = 1;
      const clamped = Math.min(1, t);
      const easeOutBack =
        1 + 2.70158 * Math.pow(clamped - 1, 3) + 1.70158 * Math.pow(clamped - 1, 2);
      group.scale.set(Math.max(0.08, easeOutBack));
      group.rotation = kind === 'swirl' ? (1 - clamped) * -1.4 : 0;
      if (t >= 1 && !landed) {
        landed = true;
        inFlightPegCells.delete(key);
        spawnBurst(center.x, center.y, color);
        drawBoard();
      }
    },
  });
}

/** Expanding shockwave ring (shield pop, freeze/gift arrival, joker highlight). */
function spawnExpandingRing(
  x: number,
  y: number,
  color: number,
  maxRadius: number,
  life = 650,
  delay = 0
): void {
  if (!app) return;
  const graphic = new PIXI.Graphics();
  graphic.position.set(x, y);
  graphic.alpha = 0;
  effectLayer.addChild(graphic);
  effects.push({
    display: graphic,
    born: performance.now() + delay,
    life,
    update: t => {
      if (t < 0) {
        graphic.alpha = 0;
        return;
      }
      const clamped = Math.min(1, t);
      const radius = Math.max(2, maxRadius * (1 - Math.pow(1 - clamped, 2)));
      graphic.clear();
      graphic.circle(0, 0, radius).stroke({ width: 3, color, alpha: 0.85 * (1 - clamped) });
      graphic.circle(0, 0, radius * 0.68).stroke({ width: 1.5, color, alpha: 0.5 * (1 - clamped) });
      graphic.alpha = 1;
    },
  });
}

/** Rotating portal ring at a cell (teleport source/destination). */
function animatePortalSwirl(
  position: { x: number; y: number },
  color: number,
  delay = 0
): void {
  if (!app || !board) return;
  const center = cellCenter(position);
  const { tileSize } = getMetrics();
  const graphic = new PIXI.Graphics();
  graphic.position.set(center.x, center.y);
  graphic.alpha = 0;
  effectLayer.addChild(graphic);
  effects.push({
    display: graphic,
    born: performance.now() + delay,
    life: 540,
    update: t => {
      if (t < 0) {
        graphic.alpha = 0;
        return;
      }
      const clamped = Math.min(1, t);
      const radius = tileSize * 0.52 * (0.55 + 0.45 * clamped);
      const spin = clamped * Math.PI * 4;
      graphic.clear();
      for (let i = 0; i < 3; i++) {
        const start = spin + (i * Math.PI * 2) / 3;
        graphic.arc(0, 0, radius * (1 - i * 0.18), start, start + Math.PI * 0.85).stroke({
          width: 3 - i * 0.6,
          color,
          alpha: 0.9 * (1 - clamped * 0.5),
        });
      }
      graphic.alpha = 1;
    },
  });
}

/** Dark vortex that swallows a peg (blackhole chaos). */
function animateBlackhole(position: { x: number; y: number }, delay = 0): void {
  if (!app || !board) return;
  const center = cellCenter(position);
  const { tileSize } = getMetrics();
  const graphic = new PIXI.Graphics();
  graphic.position.set(center.x, center.y);
  graphic.alpha = 0;
  effectLayer.addChild(graphic);
  effects.push({
    display: graphic,
    born: performance.now() + delay,
    life: 620,
    update: t => {
      if (t < 0) {
        graphic.alpha = 0;
        return;
      }
      const clamped = Math.min(1, t);
      const fade = clamped > 0.8 ? 1 - (clamped - 0.8) / 0.2 : 1;
      const radius = tileSize * 0.55 * (0.35 + 0.65 * clamped);
      graphic.clear();
      graphic.circle(0, 0, radius).fill({ color: 0x03030a, alpha: 0.95 * fade });
      const spin = clamped * Math.PI * 6;
      for (let i = 0; i < 2; i++) {
        const start = spin + i * Math.PI;
        graphic.arc(0, 0, radius * 1.25, start, start + Math.PI * 0.7).stroke({
          width: 2.5,
          color: 0x9a7bff,
          alpha: 0.85 * fade,
        });
      }
      graphic.alpha = 1;
    },
  });
}

/** Board-wide flood wave for splash chaos: water rises over the board and recedes. */
function animateFloodWave(): void {
  if (!app || !board) return;
  const { startX, startY, boardWidth, boardHeight } = getMetrics();
  const graphic = new PIXI.Graphics();
  graphic.position.set(startX, startY);
  effectLayer.addChild(graphic);
  let dropStep = -1;
  effects.push({
    display: graphic,
    born: performance.now(),
    life: 1150,
    update: t => {
      const clamped = Math.min(1, Math.max(0, t));
      const apex = Math.sin(Math.PI * clamped);
      const topY = boardHeight - apex * boardHeight * 0.62;
      const points: Array<[number, number]> = [];
      for (let x = 0; x <= boardWidth; x += 18) {
        points.push([x, topY + Math.sin(x * 0.045 + clamped * 9) * 5 * apex]);
      }
      graphic.clear();
      graphic.moveTo(0, points[0][1]);
      for (const [px, py] of points) graphic.lineTo(px, py);
      graphic.lineTo(boardWidth, boardHeight).lineTo(0, boardHeight).closePath().fill({
        color: 0x2f7fd0,
        alpha: 0.15 + 0.15 * apex,
      });
      graphic.moveTo(0, points[0][1]);
      for (const [px, py] of points) graphic.lineTo(px, py);
      graphic.stroke({ width: 3, color: 0x7fd4ff, alpha: 0.85 * apex });
      graphic.alpha = 1;

      const step = Math.floor(clamped * 8);
      if (step !== dropStep && clamped > 0 && clamped < 1) {
        dropStep = step;
        spawnBurst(startX + Math.random() * boardWidth, startY + boardHeight - 4, 0x7fd4ff);
      }
    },
  });
}

/** Horizontal wind streaks rushing across the board (storm chaos). */
function animateWindStreaks(): void {
  if (!app || !board) return;
  const { startX, startY, boardWidth, boardHeight } = getMetrics();
  const container = new PIXI.Container();
  effectLayer.addChild(container);
  const streaks: Array<{ sprite: PIXI.Sprite; rowY: number; phase: number }> = [];
  for (let i = 0; i < 8; i++) {
    const sprite = new PIXI.Sprite(visuals.spark);
    sprite.anchor.set(0.5);
    sprite.width = 52;
    sprite.height = 7;
    sprite.tint = 0xbfe3ff;
    sprite.alpha = 0;
    sprite.blendMode = 'add';
    container.addChild(sprite);
    streaks.push({
      sprite,
      rowY: startY + ((i + 0.5) / 8) * boardHeight,
      phase: (i * 0.37) % 1,
    });
  }
  effects.push({
    display: container,
    born: performance.now(),
    life: 850,
    update: t => {
      const clamped = Math.min(1, Math.max(0, t));
      for (const streak of streaks) {
        const frac = (clamped * 1.15 + streak.phase) % 1;
        streak.sprite.position.set(
          startX - 40 + frac * (boardWidth + 80),
          streak.rowY + Math.sin(clamped * 9 + streak.phase * 6) * 3
        );
        streak.sprite.alpha = Math.sin(Math.PI * frac) * 0.7;
      }
    },
  });
}

/** Orbiting vortex sparks around the board centre (tornado chaos). */
function animateTornadoSwirl(): void {
  if (!app || !board) return;
  const { startX, startY, boardWidth, boardHeight } = getMetrics();
  const cx = startX + boardWidth / 2;
  const cy = startY + boardHeight / 2;
  const baseRadius = Math.max(boardWidth, boardHeight) * 0.34;
  const container = new PIXI.Container();
  effectLayer.addChild(container);
  const tints = [0xffffff, 0x7ef9e4, 0xff9de2];
  const sparks: Array<{ sprite: PIXI.Sprite; angle0: number; ring: number }> = [];
  for (let i = 0; i < 12; i++) {
    const sprite = new PIXI.Sprite(visuals.spark);
    sprite.anchor.set(0.5);
    const size = 12 + (i % 3) * 4;
    sprite.width = size;
    sprite.height = size;
    sprite.tint = tints[i % tints.length];
    sprite.alpha = 0;
    sprite.blendMode = 'add';
    container.addChild(sprite);
    sparks.push({ sprite, angle0: (i / 12) * Math.PI * 2, ring: i % 3 });
  }
  effects.push({
    display: container,
    born: performance.now(),
    life: 1050,
    update: t => {
      const clamped = Math.min(1, Math.max(0, t));
      const alpha = Math.sin(Math.PI * clamped) * 0.9;
      for (const spark of sparks) {
        const angle = spark.angle0 + clamped * Math.PI * 5;
        const radius = baseRadius * (1.05 - 0.45 * clamped) * (0.7 + 0.15 * spark.ring);
        spark.sprite.position.set(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius * 0.62);
        spark.sprite.rotation = angle;
        spark.sprite.alpha = alpha;
      }
    },
  });
}

/** Bright vertical mirror line sweeping across the board (mirror chaos). */
function animateMirrorSweep(): void {
  if (!app || !board) return;
  const { startX, startY, boardWidth, boardHeight } = getMetrics();
  const graphic = new PIXI.Graphics();
  graphic.position.set(startX, startY);
  effectLayer.addChild(graphic);
  effects.push({
    display: graphic,
    born: performance.now(),
    life: 900,
    update: t => {
      const clamped = Math.min(1, Math.max(0, t));
      const x = clamped * boardWidth;
      const alpha = Math.sin(Math.PI * clamped);
      graphic.clear();
      graphic.rect(x - 16, -8, 32, boardHeight + 16).fill({ color: 0xffffff, alpha: 0.16 * alpha });
      graphic.moveTo(x, -8).lineTo(x, boardHeight + 8).stroke({ width: 3, color: 0xffd166, alpha: 0.85 * alpha });
      graphic.moveTo(x - 24, -8).lineTo(x - 24, boardHeight + 8).stroke({ width: 1.5, color: 0xffd166, alpha: 0.35 * alpha });
      graphic.alpha = 1;
    },
  });
}

/** Coins raining down over the board (coinRain chaos). */
function animateCoinRain(): void {
  if (!app || !board) return;
  const { startX, startY, boardWidth, boardHeight } = getMetrics();
  for (let i = 0; i < 10; i++) {
    const sprite = new PIXI.Sprite(visuals.spark);
    sprite.anchor.set(0.5);
    const size = 13 + Math.random() * 7;
    sprite.width = size;
    sprite.height = size;
    sprite.tint = 0xffd166;
    sprite.alpha = 0;
    sprite.blendMode = 'add';
    const fromX = startX + Math.random() * boardWidth;
    const fromY = startY - 26;
    const toY = startY + boardHeight * (0.45 + Math.random() * 0.4);
    const phase = Math.random() * Math.PI * 2;
    sprite.position.set(fromX, fromY);
    effectLayer.addChild(sprite);
    effects.push({
      display: sprite,
      born: performance.now() + i * 80,
      life: 950,
      update: t => {
        if (t < 0) {
          sprite.alpha = 0;
          return;
        }
        const clamped = Math.min(1, t);
        sprite.position.set(
          fromX + Math.sin(clamped * 7 + phase) * 10,
          fromY + (toY - fromY) * Math.pow(clamped, 1.6)
        );
        sprite.rotation = clamped * 4;
        sprite.alpha = clamped > 0.8 ? 1 - (clamped - 0.8) / 0.2 : 1;
      },
    });
  }
}

/** Arrival celebration at a single cell: frost crystals settle (freeze) or coin sparkles rise (gift). */
function animateCellFlash(position: { x: number; y: number }, color: number, kind: 'freeze' | 'gift'): void {
  const center = cellCenter(position);
  const { tileSize } = getMetrics();
  spawnExpandingRing(center.x, center.y, color, tileSize * 1.15, 750);
  spawnBurst(center.x, center.y, color);
  for (let i = 0; i < 6; i++) {
    const sprite = new PIXI.Sprite(visuals.spark);
    sprite.anchor.set(0.5);
    const size = 8 + Math.random() * 6;
    sprite.width = size;
    sprite.height = size;
    sprite.tint = color;
    sprite.alpha = 0;
    sprite.blendMode = 'add';
    const offsetX = (Math.random() - 0.5) * tileSize * 1.1;
    const fromY = kind === 'freeze' ? center.y - tileSize * 0.9 : center.y + tileSize * 0.35;
    const toY = kind === 'freeze' ? center.y : center.y - tileSize * 0.85;
    sprite.position.set(center.x + offsetX, fromY);
    effectLayer.addChild(sprite);
    effects.push({
      display: sprite,
      born: performance.now() + i * 70,
      life: 560,
      update: t => {
        if (t < 0) {
          sprite.alpha = 0;
          return;
        }
        const clamped = Math.min(1, t);
        sprite.position.set(center.x + offsetX + Math.sin(clamped * 6 + i) * 4, fromY + (toY - fromY) * clamped);
        sprite.alpha = Math.sin(Math.PI * clamped) * 0.9;
      },
    });
  }
}

/** Brief camera roll that decays back to level (shake chaos). */
function animateBoardTilt(): void {
  if (!app || !board) return;
  const container = new PIXI.Container();
  effectLayer.addChild(container);
  effects.push({
    display: container,
    born: performance.now(),
    life: 620,
    update: t => {
      const clamped = Math.min(1, Math.max(0, t));
      boardLayer.rotation = Math.sin(clamped * Math.PI * 8) * 0.006 * (1 - clamped);
      if (clamped >= 1) boardLayer.rotation = 0;
    },
  });
}

/** Pulse the HUD button of a joker whose state just changed (luckCut / jokerGift / ad reward). */
function highlightJokerButton(type: Joker['type'], kind: 'lost' | 'gain'): void {
  if (!app || !jokerDeck) return;
  const index = jokerDeck.getAll().findIndex(joker => joker.type === type);
  if (index < 0) return;
  const child = jokerContainer.children[index];
  if (!child) return;
  const bounds = child.getBounds();
  const cx = bounds.x + bounds.width / 2;
  const cy = bounds.y + bounds.height / 2;
  const color = kind === 'lost' ? 0xff7b7b : 0x7cf57c;
  spawnExpandingRing(cx, cy, color, Math.max(bounds.width, bounds.height) * 0.85, 750);
  spawnBurst(cx, cy, color);
  spawnScorePopup(cx, cy - 8, kind === 'lost' ? t('scene.toast.jokerClosed') : t('scene.toast.jokerReady'), color);
}

export type BoardChangeMode =
  | 'generic'
  | 'ghost'
  | 'blackhole'
  | 'teleport'
  | 'mirror'
  | 'storm'
  | 'tornado'
  | 'explode'
  | 'sweep'
  | 'magnet'
  | 'rocket'
  | 'combo';

/** Play the thematic overlay + tile animation for a chaos result. */
function playChaosAnimation(result: ChaosResult, before: Map<string, 'peg' | 'hole'>, color: number): void {
  if (menuMode) {
    animateBoardChanges(before, color);
    return;
  }
  switch (result.id) {
    case 'splash':
      animateFloodWave();
      animateBoardChanges(before, color);
      break;
    case 'ghost':
      animateBoardChanges(before, color, 'ghost');
      break;
    case 'blackhole':
      animateBoardChanges(before, color, 'blackhole');
      break;
    case 'mirrorJoke':
      animateMirrorSweep();
      animateBoardChanges(before, color, 'mirror');
      break;
    case 'storm':
      animateWindStreaks();
      animateBoardChanges(before, color, 'storm');
      break;
    case 'tornado':
      animateTornadoSwirl();
      animateBoardChanges(before, color, 'tornado');
      break;
    case 'teleport':
      animateBoardChanges(before, color, 'teleport');
      break;
    default:
      animateBoardChanges(before, color);
      break;
  }
}

/**
 * Animate every board change between `before` and the current state:
 * paired removals/additions become flights, leftover removals vanish,
 * leftover additions pop in. The `mode` picks the physical style so each
 * joker/chaos reads differently (rocket streak, portal hop, explosion,
 * ghost drift, blackhole implosion, broom sweep, magnet pull...).
 */
function animateBoardChanges(
  before: Map<string, 'peg' | 'hole'>,
  color: number,
  mode: BoardChangeMode = 'generic'
): void {
  if (!board || before.size === 0) return;
  const { removed, added } = changedTilePositions(before);
  if (removed.length === 0 && added.length === 0) return;

  // Rocket: the diff cannot tell which removal is the launch pad. It is the
  // cell two steps behind the landing cell, through the jumped peg.
  if (mode === 'rocket' && added.length === 1 && removed.length === 2) {
    const dest = added[0];
    for (const jumped of removed) {
      const dirX = dest.x - jumped.x;
      const dirY = dest.y - jumped.y;
      if (Math.abs(dirX) + Math.abs(dirY) !== 1) continue;
      const fromPos = { x: jumped.x - dirX, y: jumped.y - dirY };
      const other = removed.find(candidate => candidate !== jumped);
      if (other && other.x === fromPos.x && other.y === fromPos.y) {
        animatePegFlight(fromPos, dest, 0xff8c42, 520, 0, 'straight');
        animatePegVanish(jumped, 0xff8c42, 240, 'explode');
        return;
      }
    }
  }

  const flightKind: PegFlightKind =
    mode === 'magnet' ? 'attract' : mode === 'rocket' ? 'straight' : 'arc';
  const flightLife =
    mode === 'magnet'
      ? 660
      : mode === 'rocket'
        ? 520
        : mode === 'tornado'
          ? 800
          : mode === 'mirror' || mode === 'storm'
            ? 700
            : 560;
  const flightDelayStep =
    mode === 'combo' ? 260 : mode === 'teleport' ? 260 : mode === 'tornado' ? 80 : mode === 'mirror' || mode === 'storm' ? 70 : 60;
  const vanishKind: PegVanishKind =
    mode === 'ghost'
      ? 'ghost'
      : mode === 'blackhole'
        ? 'implode'
        : mode === 'explode'
          ? 'explode'
          : mode === 'sweep'
            ? 'sweep'
            : mode === 'teleport'
              ? 'portal'
              : 'generic';
  const vanishDelayStep =
    mode === 'explode' ? 110 : mode === 'sweep' ? 90 : mode === 'ghost' ? 120 : mode === 'blackhole' ? 100 : 50;
  const appearKind: 'pop' | 'swirl' = mode === 'teleport' ? 'swirl' : 'pop';
  const effectColor =
    mode === 'ghost'
      ? 0xbcd4ff
      : mode === 'blackhole'
        ? 0x9a7bff
        : mode === 'explode'
          ? 0xffa03d
          : mode === 'sweep'
            ? 0xd8b07a
            : mode === 'teleport'
              ? 0xb18cff
              : mode === 'magnet'
                ? 0xff8c6b
                : color;

  const usedRemoved = new Set<number>();
  const pairedAdded = new Set<string>();
  let flightIndex = 0;
  for (const target of added.slice(0, 8)) {
    let bestIndex = -1;
    let bestDistance = Infinity;
    removed.forEach((source, index) => {
      if (usedRemoved.has(index)) return;
      const distance =
        (source.x - target.x) * (source.x - target.x) +
        (source.y - target.y) * (source.y - target.y);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = index;
      }
    });
    if (bestIndex < 0) continue;
    usedRemoved.add(bestIndex);
    pairedAdded.add(keyOf(target));
    const delay = flightIndex * flightDelayStep;
    if (mode === 'teleport') {
      // Literally teleport: spin away at the source, then swirl in at the
      // destination — the peg never travels across the board.
      animatePegVanish(removed[bestIndex], effectColor, delay, 'portal');
      animatePegAppear(target, effectColor, delay + 430, 'swirl');
      animatePortalSwirl(removed[bestIndex], effectColor, delay);
      animatePortalSwirl(target, effectColor, delay + 400);
    } else {
      animatePegFlight(removed[bestIndex], target, effectColor, flightLife, delay, flightKind);
    }
    flightIndex++;
  }

  removed
    .filter((_, index) => !usedRemoved.has(index))
    .slice(0, 8)
    .forEach((position, index) => {
      animatePegVanish(position, effectColor, index * vanishDelayStep, vanishKind);
      if (mode === 'blackhole') animateBlackhole(position, index * vanishDelayStep);
    });

  added
    .filter(position => !pairedAdded.has(keyOf(position)))
    .slice(0, 8)
    .forEach((position, index) => animatePegAppear(position, effectColor, index * 50, appearKind));
}

function flashChangedTiles(before: Map<string, 'peg' | 'hole'>, color: number): void {
  animateBoardChanges(before, color);
}

function spawnFlash(color: number, alpha: number): void {
  if (!app) return;
  const graphic = new PIXI.Graphics()
    .rect(0, 0, app.screen.width, app.screen.height)
    .fill({ color, alpha });
  effectLayer.addChild(graphic);
  effects.push({
    display: graphic,
    born: performance.now(),
    life: 360,
    update: t => {
      graphic.alpha = 1 - t;
    },
  });
}

function spawnScorePopup(x: number, y: number, text: string, color = 0xffd166): void {
  if (!app) return;
  const label = makeText(text, {
    fontFamily: 'Orbitron, Arial',
    fontSize: isCompact() ? 13 : 16,
    fontWeight: 'bold',
    fill: color,
    align: 'center',
    dropShadow: { color: 0x000000, alpha: 0.75, blur: 5, distance: 2, angle: Math.PI / 2 },
  });
  label.anchor.set(0.5);
  label.position.set(x, y);
  effectLayer.addChild(label);
  effects.push({
    display: label,
    born: performance.now(),
    life: 850,
    update: t => {
      label.position.set(x, y - 44 * t);
      label.alpha = t > 0.55 ? 1 - (t - 0.55) / 0.45 : 1;
      const scale = 1 + Math.sin(Math.min(1, t / 0.18) * Math.PI * 0.5) * 0.18;
      label.scale.set(scale);
    },
  });
}

function spawnBurst(x: number, y: number, color: number): void {
  if (!app) return;
  const now = performance.now();
  for (let i = 0; i < 9; i++) {
    const angle = (Math.PI * 2 * i) / 9 + Math.random() * 0.3;
    const distance = 18 + Math.random() * 24;
    const dot = new PIXI.Sprite(visuals.spark);
    dot.anchor.set(0.5);
    dot.width = 10 + Math.random() * 7;
    dot.height = dot.width;
    dot.tint = color;
    dot.alpha = 0.95;
    dot.blendMode = 'add';
    dot.position.set(x, y);
    const baseScale = dot.scale.x;
    effectLayer.addChild(dot);
    effects.push({
      display: dot,
      born: now,
      life: 420,
      update: t => {
        dot.position.set(x + Math.cos(angle) * distance * t, y + Math.sin(angle) * distance * t);
        dot.alpha = (1 - t) * 0.9;
        dot.scale.set(baseScale * (1 - t * 0.35));
      },
    });
  }
}

function clearEffects(): void {
  effects.length = 0;
  inFlightPegCells.clear();
  if (boardLayer) {
    boardLayer.rotation = 0;
    boardLayer.scale.set(1);
  }
  clearContainer(effectLayer);
}

function onTick(ticker: PIXI.Ticker): void {
  if (!app || !board) return;
  const now = performance.now();
  const dt = Math.min(0.05, ticker.deltaMS / 1000);

  for (const particle of ambientParticles) {
    particle.y -= particle.speed * dt;
    particle.x += Math.sin(now * 0.0006 + particle.phase) * particle.drift * dt;
    if (particle.y < -12) {
      particle.y = app.screen.height + 12;
      particle.x = Math.random() * app.screen.width;
    }
    if (particle.x < -12) particle.x = app.screen.width + 12;
    else if (particle.x > app.screen.width + 12) particle.x = -12;
    particle.sprite.position.set(particle.x, particle.y);
    particle.sprite.alpha =
      particle.baseAlpha * (0.7 + 0.3 * Math.sin(now * 0.0012 + particle.phase));
  }

  for (const pulse of pulseSprites) {
    const wave = Math.sin(now * 0.0045 + pulse.phase);
    pulse.sprite.scale.set(pulse.baseScale * (1 + wave * 0.06));
    pulse.sprite.alpha = pulse.baseAlpha * (0.72 + 0.28 * wave);
  }

  if (!menuMode && currentOverlay === 'none') tickCountdown(ticker.deltaMS);
  tickPendingChaos(now);

  if (
    timeLeft !== null &&
    currentOverlay === 'none' &&
    !solutionPlaying &&
    !isAnimating &&
    !levelTransitioning &&
    !isCountdownActive()
  ) {
    timeLeft = Math.max(0, timeLeft - ticker.deltaMS / 1000);
    infoText.text = timerLabel();
    if (timeLeft <= 0) finishLevel('timeout');
  }

  if (now < shakeUntil) {
    const strength = (shakeUntil - now) / 420;
    boardLayer.position.set(
      Math.sin(now * 0.09) * 8 * strength,
      Math.cos(now * 0.13) * 5 * strength
    );
  } else if (boardLayer.position.x !== 0 || boardLayer.position.y !== 0) {
    boardLayer.position.set(0, 0);
  }

  for (let i = effects.length - 1; i >= 0; i--) {
    const effect = effects[i];
    const t = Math.min(1, (now - effect.born) / effect.life);
    effect.update(t);
    if (t >= 1) {
      effect.display.destroy();
      effects.splice(i, 1);
    }
  }

  if (toastText && toastText.text) {
    if (now < toastUntil) {
      toastText.alpha = Math.min(1, (toastUntil - now) / 300);
    } else {
      toastText.alpha -= 0.04;
      if (toastText.alpha <= 0) toastText.text = '';
    }
  }
}

function vibrate(pattern: number | number[]): void {
  if (!isHapticsEnabled()) return;
  try {
    // Chrome logs a console error when vibrating before any real user gesture;
    // skip silently so automated/initial renders stay clean.
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    navigator.vibrate?.(pattern);
  } catch {
    // Haptics are best-effort and unsupported on many desktop browsers.
  }
}

/* ------------------------------------------------------------------ */
/* Guided first-move tutorial + move suggestion (Öneri).               */
/* ------------------------------------------------------------------ */

function tutorialMovablePegs(): Tile[] {
  if (!board) return [];
  const seen = new Set<string>();
  const pegs: Tile[] = [];
  for (const move of board.getValidMoves()) {
    const key = keyOf(move.from.position);
    if (seen.has(key)) continue;
    seen.add(key);
    pegs.push(move.from);
  }
  return pegs;
}

function startTutorial(): void {
  if (menuMode || !board) return;
  tutorialPhase = 'select';
  analyticsQueue.track('tutorial_started', {});
  drawBoard();
  updateTutorialPanel();
  setStatus(t('scene.tutorial.startHint'), 0xffd166, 3000);
}

function endTutorial(seen: boolean): void {
  tutorialPhase = null;
  if (seen) markOnboardingSeen();
  updateTutorialPanel();
  drawBoard();
}

function layoutTutorialPanel(): void {
  if (!tutorialLayer) return;
  if (!tutorialPhase || menuMode) {
    tutorialLayer.visible = false;
    return;
  }
  tutorialLayer.visible = true;
  updateTutorialPanel();
}

function updateTutorialPanel(): void {
  if (!tutorialLayer || !app) return;
  clearContainer(tutorialLayer);
  if (!tutorialPhase || menuMode) {
    tutorialLayer.visible = false;
    return;
  }
  tutorialLayer.visible = true;
  const { compact, short } = getMetrics();
  const w = app.screen.width;
  const h = app.screen.height;
  const panelW = Math.min(w - safeInsets.left - safeInsets.right - 24, 520);
  const panelH = short ? 66 : compact ? 78 : 86;
  const statusY = h - safeInsets.bottom - (short || compact ? 72 : 52);
  const x = (w - panelW) / 2;
  const y = Math.max(safeInsets.top + 70, statusY - panelH - 24);

  const panel = new PIXI.Graphics();
  panel
    .roundRect(x + 3, y + 5, panelW - 6, panelH - 5, 14)
    .fill({ color: 0x000000, alpha: 0.3 });
  panel
    .roundRect(x, y, panelW, panelH, 14)
    .fill({ color: 0x1a1730, alpha: 0.97 })
    .stroke({ width: 1.5, color: 0xffd166, alpha: 0.85 });
  tutorialLayer.addChild(panel);

  const stepLabel = tutorialPhase === 'select' ? '1 / 3' : tutorialPhase === 'target' ? '2 / 3' : '3 / 3';
  const message =
    tutorialPhase === 'select'
      ? t('scene.tutorial.selectStep')
      : tutorialPhase === 'target'
        ? t('scene.tutorial.targetStep')
        : t('scene.tutorial.doneStep', { limit: currentConfig?.passLimit ?? 2 });

  const text = makeText(message, {
    fontSize: compact ? 11 : 12,
    fill: 0xfff3d6,
    wordWrap: true,
    wordWrapWidth: panelW - (tutorialPhase === 'done' ? 120 : 64),
    lineHeight: compact ? 14 : 16,
  });
  text.position.set(x + 12, y + 10);
  tutorialLayer.addChild(text);

  const badge = makeText(stepLabel, {
    fontFamily: 'Orbitron, Arial',
    fontSize: 10,
    fill: 0xffd166,
    fontWeight: 'bold',
  });
  badge.anchor.set(1, 0);
  badge.position.set(x + panelW - 12, y + 8);
  tutorialLayer.addChild(badge);

  if (tutorialPhase === 'done') {
    const okButton = new UIButton(t('scene.tutorial.okButton'), () => endTutorial(true), {
      width: 96,
      height: 36,
      fontSize: 12,
      fill: 0x224530,
      stroke: 0x4ade80,
    });
    okButton.position.set(x + panelW - 108, y + panelH - 44);
    tutorialLayer.addChild(okButton);
  } else {
    const skipButton = new UIButton(t('scene.tutorial.skipButton'), () => {
      analyticsQueue.track('tutorial_skipped', { phase: tutorialPhase ?? 'none' });
      endTutorial(true);
      setStatus(t('scene.tutorial.skippedStatus'));
    }, {
      width: 58,
      height: 30,
      fontSize: 11,
      fill: 0x252b46,
      stroke: 0x5f6f9c,
    });
    skipButton.position.set(x + panelW - 68, y + panelH - 38);
    tutorialLayer.addChild(skipButton);
  }

  tutorialLayer.x = 0;
  tutorialLayer.y = 0;
}

function useHint(): void {
  if (isAnimating || levelTransitioning || currentOverlay !== 'none' || isCountdownActive() || menuMode || solutionPlaying || solutionFinished) return;
  if (tutorialPhase) {
    setStatus(t('scene.tutorial.hintBlocked'), 0xffd166, 2600);
    sfx.invalid();
    return;
  }
  const suggestion = suggestMove(board, freezeAt);
  if (!suggestion) {
    setStatus(t('scene.status.noMovesHint'));
    sfx.invalid();
    return;
  }
  const from = board.getTileAt(suggestion.from.x, suggestion.from.y);
  const to = board.getTileAt(suggestion.to.x, suggestion.to.y);
  if (!from || !to || from.type !== 'peg') return;

  const freeLeft = hintStore.freeRemaining();
  let paid = false;
  if (freeLeft > 0) {
    hintStore.useFree();
  } else if (economyStore.spendCoins(HINT_COIN_COST)) {
    paid = true;
  } else {
    showToast(t('scene.toast.hintCost', { cost: HINT_COIN_COST, coins: economyStore.coins }), 0xffaa66);
    sfx.invalid();
    return;
  }

  board.tiles.forEach(t => (t.isSelected = false));
  from.isSelected = true;
  selectedTile = from;
  drawBoard();
  const metrics = getMetrics();
  const centerOf = (pos: { x: number; y: number }) => ({
    x: metrics.startX + pos.x * metrics.step + metrics.tileSize / 2,
    y: metrics.startY + pos.y * metrics.step + metrics.tileSize / 2,
  });
  const fromCenter = centerOf(suggestion.from);
  const toCenter = centerOf(suggestion.to);
  spawnExpandingRing(fromCenter.x, fromCenter.y, 0xffd166, metrics.tileSize * 0.9, 750);
  spawnExpandingRing(toCenter.x, toCenter.y, 0x7ef9e4, metrics.tileSize * 0.9, 900, 180);
  sfx.select();
  analyticsQueue.track('hint_used', { free: !paid, chapter: currentChapter });
  const quotaNote = paid
    ? `(-${HINT_COIN_COST} 🪙)`
    : t('scene.status.hintFreeNote', { n: hintStore.freeRemaining() });
  setStatus(t('scene.status.hintSuggestion', { reason: suggestion.reason, quota: quotaNote }), 0xffd166, 3400);
  refreshHud();
}

function selectTile(tile: Tile): void {
  if (pendingJokerTarget) return;
  if (tile.type !== 'peg' || isAnimating || levelTransitioning || currentOverlay !== 'none') return;
  if (freezeAt && keyOf(tile.position) === keyOf(freezeAt)) {
    setStatus(t('scene.status.frozenPeg'), 0x9fe8ff);
    sfx.invalid();
    return;
  }
  if (tutorialPhase === 'select' && !tutorialMovablePegs().includes(tile)) {
    setStatus(t('scene.status.tutorialTapGoldPeg'), 0xffd166, 2200);
    sfx.invalid();
    return;
  }
  board.tiles.forEach(t => (t.isSelected = false));
  tile.isSelected = true;
  selectedTile = tile;
  if (tutorialPhase === 'select') {
    tutorialPhase = 'target';
    updateTutorialPanel();
  }
  drawBoard();
  setStatus(
    extraMoveActive
      ? t('scene.status.extraMovePickHole')
      : t('scene.status.pickTargetHole')
  );
  vibrate(8);
  sfx.select();
}

function clearSelection(message = t('scene.status.selectionCleared')): void {
  if (!selectedTile) return;
  selectedTile.isSelected = false;
  selectedTile = null;
  if (tutorialPhase === 'target') {
    tutorialPhase = 'select';
    updateTutorialPanel();
  }
  drawBoard();
  setStatus(message);
}

function tryMove(from: Tile, to: Tile): boolean {
  if (pendingJokerTarget) return false;
  if (isAnimating || levelTransitioning || currentOverlay !== 'none') return false;
  if (
    tutorialPhase === 'target' &&
    !extraMoveActive &&
    !board.getValidMoves().some(m => m.from === from && m.to === to)
  ) {
    setStatus(t('scene.status.tutorialTapGoldHole'), 0xffd166, 2200);
    sfx.invalid();
    return false;
  }

  if (extraMoveActive && from.type === 'peg' && to.type === 'hole' && from !== to) {
    if (!board.forceMove(from, to)) return false;
    runForceMoveUsed = true;
    extraMoveActive = false;
    comboStreak = 0;
    selectedTile = null;
    sfx.joker();
    const { startX, startY, step, tileSize } = getMetrics();
    animatePegFlight(from.position, to.position, 0xffd166, 540);
    spawnScorePopup(
      startX + to.position.x * step + tileSize / 2,
      startY + to.position.y * step,
      t('scene.status.extraMoveLabel')
    );
    spawnFlash(0xffd166, 0.1);
    drawBoard();
    refreshHud();
    setStatus(t('scene.status.extraMoveUsed'), 0xffd166);
    checkGameState();
    return true;
  }

  const move = board.getValidMoves().find(m => m.from === from && m.to === to);
  if (!move) return false;
  onTargetClick(move);
  return true;
}

function gamePoint(event: PointerEvent): { x: number; y: number } | null {
  const rect = app.canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  return {
    x: ((event.clientX - rect.left) / rect.width) * app.screen.width,
    y: ((event.clientY - rect.top) / rect.height) * app.screen.height,
  };
}

function tileAt(point: { x: number; y: number }): Tile | null {
  const { startX, startY, step, tileSize } = getMetrics();
  const maxDist = Math.max(tileSize, step) * 0.62;
  let best: Tile | null = null;
  let bestSq = maxDist * maxDist;
  for (const tile of board.tiles) {
    const cx = startX + tile.position.x * step + tileSize / 2;
    const cy = startY + tile.position.y * step + tileSize / 2;
    const dx = point.x - cx;
    const dy = point.y - cy;
    const sq = dx * dx + dy * dy;
    if (sq <= bestSq) {
      bestSq = sq;
      best = tile;
    }
  }
  return best;
}

/** Tap handling while a joker is being aimed at the board. */
function handleJokerTargetTap(tile: Tile): void {
  const pending = pendingJokerTarget;
  if (!pending) return;
  const { joker } = pending;

  if (pending.phase === 'peg') {
    if (tile.type !== 'peg') {
      setStatus(t('scene.jokerTarget.needPeg'), 0xffaa66, 2200);
      sfx.invalid();
      return;
    }
    if (jokerTargetKind(joker.type) === 'peg') {
      if (joker.type === 'combo' && !board.getValidMoves().some(m => m.from === tile)) {
        setStatus(t('scene.jokerTarget.comboNoJump'), 0xffaa66, 2200);
        sfx.invalid();
        return;
      }
      if (activateJoker(joker, { ...tile.position })) {
        pendingJokerTarget = null;
        markJokerSeen(joker.type);
      }
      return;
    }
    // pegHole jokers (magnet/portal): this tap chooses the peg.
    pending.peg = tile;
    pending.phase = 'hole';
    board.tiles.forEach(tt => (tt.isSelected = false));
    tile.isSelected = true;
    selectedTile = tile;
    drawBoard();
    setStatus(t(jokerTargetHintKey(joker, 'hole')), 0xffd166, 4000);
    vibrate(8);
    sfx.select();
    return;
  }

  // hole phase
  if (tile.type !== 'hole' || !pending.peg) {
    setStatus(t('scene.jokerTarget.needHole'), 0xffaa66, 2200);
    sfx.invalid();
    return;
  }
  const fromPos = { ...pending.peg.position };
  if (activateJoker(joker, fromPos, { ...tile.position })) {
    pendingJokerTarget = null;
    markJokerSeen(joker.type);
  }
  // On failure (e.g. unsafe portal hole) targeting stays in hole phase.
}

function onBoardPointerDown(event: PointerEvent): void {
  // Checked first: a tap must interrupt playback even mid-animation.
  if (solutionPlaying) {
    cancelSolutionPlayback();
    setStatus(t('scene.solution.stopped'), 0xffd166, 2600);
    return;
  }
  if (currentOverlay !== 'none' || isAnimating || levelTransitioning) return;
  if (solutionFinished) return;
  hideKeyboardCursor();
  if (isCountdownActive()) return;
  if (event.pointerType === 'mouse' && event.button !== 0) return;

  const point = gamePoint(event);
  const tile = point ? tileAt(point) : null;
  if (!tile) return;

  if (pendingJokerTarget) {
    handleJokerTargetTap(tile);
    event.preventDefault();
    return;
  }

  const wasSelected = selectedTile === tile;
  boardPointer = {
    pointerId: event.pointerId,
    origin: tile,
    startX: point!.x,
    startY: point!.y,
    moved: false,
    wasSelected,
  };

  if (tile.type === 'peg' && !wasSelected) {
    // Selecting on pointer-down gives touch users instant target feedback and
    // lets a single gesture continue into a drag-to-move.
    selectTile(tile);
  }

  try {
    app.canvas.setPointerCapture(event.pointerId);
  } catch {
    // Pointer capture is optional; document-level pointer events still work.
  }
  event.preventDefault();
}

function onBoardPointerMove(event: PointerEvent): void {
  if (!boardPointer || boardPointer.pointerId !== event.pointerId) return;
  const point = gamePoint(event);
  if (!point) return;

  if (Math.hypot(point.x - boardPointer.startX, point.y - boardPointer.startY) > DRAG_THRESHOLD) {
    boardPointer.moved = true;
  }

  if (!boardPointer.moved || boardPointer.origin.type !== 'peg') return;
  const { tileSize } = getMetrics();
  if (!dragGhost) {
    const radius = tileSize * 0.32;
    dragGhost = new PIXI.Sprite(visuals.peg);
    dragGhost.anchor.set(0.5);
    dragGhost.width = radius * 2.08;
    dragGhost.height = radius * 2.08;
    dragGhost.alpha = 0.92;
    effectLayer.addChild(dragGhost);
  }
  dragGhost.position.set(point.x, point.y);
}

function releaseBoardPointer(event: PointerEvent): void {
  boardPointer = null;
  dragGhost?.destroy();
  dragGhost = null;
  try {
    if (app.canvas.hasPointerCapture(event.pointerId)) {
      app.canvas.releasePointerCapture(event.pointerId);
    }
  } catch {
    // Capture may already have been released by the browser.
  }
}

function onBoardPointerUp(event: PointerEvent): void {
  if (!boardPointer || boardPointer.pointerId !== event.pointerId) return;
  const pointer = boardPointer;
  const point = gamePoint(event);
  const tile = point ? tileAt(point) : null;
  releaseBoardPointer(event);

  if (tile && tile !== pointer.origin) {
    if (tryMove(pointer.origin, tile)) {
      vibrate(12);
      return;
    }
    if (tile.type === 'peg') {
      selectTile(tile);
      return;
    }
    setStatus(t('scene.status.invalidTarget'), 0xffaa66);
    sfx.invalid();
    return;
  }

  if (pointer.origin.type === 'hole') {
    if (selectedTile) {
      if (tryMove(selectedTile, pointer.origin)) vibrate(12);
      else setStatus(t('scene.status.invalidTarget'), 0xffaa66);
    } else {
      setStatus(t('scene.status.selectPegFirst'));
    }
    return;
  }

  if (pointer.origin.type === 'peg') {
    if (pointer.moved) {
      setStatus(
        tutorialPhase === 'select'
          ? t('scene.status.tutorialTapGoldPeg')
          : extraMoveActive
            ? t('scene.status.extraMoveDropHole')
            : t('scene.status.dropPegValid'),
        0xffaa66
      );
    } else if (pointer.wasSelected) {
      clearSelection();
    } else if (tutorialPhase === 'select') {
      setStatus(t('scene.status.tutorialTapGoldPeg'), 0xffd166, 2200);
    } else {
      setStatus(
        extraMoveActive ? t('scene.status.extraMovePickHole') : t('scene.status.pickTargetHole')
      );
    }
  }
}

function onBoardPointerCancel(event: PointerEvent): void {
  if (!boardPointer || boardPointer.pointerId !== event.pointerId) return;
  releaseBoardPointer(event);
}

function onTargetClick(move: Move): void {
  if (isAnimating || levelTransitioning || currentOverlay !== 'none') return;
  performMove(move);
}

function performMove(move: Move): void {
  isAnimating = true;
  // Captured now: if playback is cancelled mid-flight, this move still
  // finishes silently (no score/missions/chaos) instead of leaking points.
  const wasSolutionMove = solutionPlaying;
  const metrics = getMetrics();
  const { tileSize, step, startX, startY } = metrics;

  const fromCx = startX + move.from.position.x * step + tileSize / 2;
  const fromCy = startY + move.from.position.y * step + tileSize / 2;
  const toCx = startX + move.to.position.x * step + tileSize / 2;
  const toCy = startY + move.to.position.y * step + tileSize / 2;
  const radius = tileSize * 0.32;

  const animPeg = new PIXI.Sprite(visuals.peg);
  animPeg.anchor.set(0.5);
  animPeg.width = radius * 2.08;
  animPeg.height = radius * 2.08;
  animPeg.position.set(fromCx, fromCy);
  effectLayer.addChild(animPeg);
  spawnBurst(fromCx, fromCy, 0x7ef9e4);

  const originalType = move.from.type;
  move.from.type = 'hole';
  drawBoard();

  const startTime = performance.now();
  const animate = () => {
    const progress = Math.min((performance.now() - startTime) / MOVE_DURATION, 1);
    const ease = 1 - Math.pow(1 - progress, 3);
    animPeg.position.set(
      fromCx + (toCx - fromCx) * ease,
      fromCy + (toCy - fromCy) * ease
    );

    if (progress < 1) {
      requestAnimationFrame(animate);
      return;
    }

    if (!animPeg.destroyed) animPeg.destroy();
    move.from.type = originalType;
    board.makeMove(move);
    selectedTile = null;
    isAnimating = false;
    freezeAt = null;

    if (wasSolutionMove) {
      // Solution playback: advance silently — no score, missions, chaos or
      // level-end rewards for watching the solver play.
      drawBoard();
      refreshHud();
      if (!solutionPlaying) return; // cancelled mid-flight: stop here
      setStatus(t('scene.solution.step', { i: solutionIndex, n: solutionMoves.length }), 0x9fe8ff, 5000);
      scheduleSolutionStep(340);
      return;
    }

    runMoveLog.push({
      from: { ...move.from.position },
      jumpOver: { ...move.jumpOver.position },
      to: { ...move.to.position },
    });
    runUndoneMoves = [];
    runCaptures++;
    comboStreak++;
    bestComboStreak = Math.max(bestComboStreak, comboStreak);
    const gainedBonus = comboBonusForStreak(comboStreak);
    runComboBonus += gainedBonus;
    const gainedPoints = 100 + gainedBonus;
    spawnScorePopup(
      toCx,
      toCy - tileSize * 0.55,
      `+${gainedPoints}${comboStreak >= 3 ? ` 🔥x${comboStreak}` : ''}`,
      gainedBonus > 0 ? 0xffd166 : 0xffffff
    );
    sfx.capture(comboStreak);
    statsStore.bump('moves');
    statsStore.bump('captures');
    statsStore.recordCombo(comboStreak);
    missionsStore.add('captures', 1);
    missionsStore.recordMax('comboBest', comboStreak);
    if (runCaptures === 1) analyticsQueue.track('first_capture', { chapter: currentChapter });
    if (comboStreak === 3 || comboStreak === 5 || comboStreak === 8 || comboStreak === 12) {
      analyticsQueue.track('combo_reached', { streak: comboStreak });
    }

    if (giftHole && keyOf(giftHole) === keyOf(move.to.position)) {
      economyStore.addCoins(3);
      statsStore.bump('coinsEarned', 3);
      missionsStore.add('coinsEarned', 3);
      giftHole = null;
      showToast(t('scene.toast.giftHole'), 0x7cf57c);
    }
    if (timeLeft !== null) timeLeft += 2;
    spawnBurst(toCx, toCy, 0xf6c445);
    spawnBurst(toCx, toCy, 0xffffff);

    if (tutorialPhase === 'target') {
      tutorialPhase = 'done';
      markOnboardingSeen();
      analyticsQueue.track('tutorial_completed', {});
      updateTutorialPanel();
    }

    drawBoard();
    refreshHud();
    checkGameState();
    if (!levelTransitioning) {
      // A rolled joke is queued briefly (see scheduleChaos) so this move's
      // result is visible first; the joke then replaces this status line.
      maybeChaosAfterMove();
      if (currentOverlay === 'none') {
        setStatus(
          tutorialPhase === 'done'
            ? t('scene.status.moveDoneTutorial', { limit: currentConfig.passLimit })
            : t('scene.status.moveDone'),
          0xdde6ff,
          tutorialPhase === 'done' ? 3200 : 900
        );
      }
    }
  };

  requestAnimationFrame(animate);
}

function activateJoker(joker: Joker, target?: Position, hole?: Position): boolean {
  if (isAnimating || levelTransitioning || currentOverlay !== 'none' || isCountdownActive()) return false;
  if (usedJokers.has(joker.type)) return false;
  if (dailyMode && dailyScenario?.allowJokers === false) {
    showToast(t('scene.toast.jokerBlockedDaily'), 0xffaa66);
    return false;
  }

  const isFree = freeJokers.has(joker.type);
  if (!isFree && economyStore.getInventory(joker.type) <= 0) {
    showToast(t('scene.toast.noJoker'), 0xffaa66);
    return false;
  }

  // Deck uses an `activated` flag internally; keep it in sync with our own
  // per-level usage/free-joker state before applying the effect.
  jokerDeck.setAvailable(joker.type, true);
  const before = tileStateSnapshot();
  const result = jokerDeck.activateJokerAt(joker.type, board, target, hole);
  if (result.success) {
    usedJokers.add(joker.type);
    comboStreak = 0;
    sfx.joker();
    statsStore.bump('jokersUsed');
    missionsStore.add('jokersUsed', 1);
    analyticsQueue.track('joker_used', { type: joker.type });
    if (joker.type === 'shield') shieldCharges = 1;
    if (joker.type === 'reverse') reverseCharges = 1;
    if (joker.type === 'extra-move') extraMoveActive = true;
    if (!isFree) economyStore.consumeJoker(joker.type);
    selectedTile = null;
    spawnFlash(0x7cf57c, 0.38);
    shakeUntil = performance.now() + 360;
    if (joker.type === 'shield' || joker.type === 'reverse' || joker.type === 'extra-move') {
      const centerX = app.screen.width / 2;
      const centerY = app.screen.height / 2;
      spawnBurst(centerX, centerY, 0x7cf57c);
      spawnBurst(centerX, centerY, 0xffd166);
    }
    announceEffect(joker.icon, joker.name, result.message, 0x7cf57c, 1900, 550);
    lastEffectAnimation = `joker:${joker.type}`;
    const jokerMode: Record<Joker['type'], BoardChangeMode> = {
      rocket: 'rocket',
      bomb: 'explode',
      magnet: 'magnet',
      shield: 'generic',
      reverse: 'generic',
      'extra-move': 'generic',
      sweep: 'sweep',
      combo: 'combo',
      portal: 'teleport',
    };
    const jokerColor: Record<Joker['type'], number> = {
      rocket: 0xff8c42,
      bomb: 0xffa03d,
      magnet: 0xff8c6b,
      shield: 0x7ef9e4,
      reverse: 0xb18cff,
      'extra-move': 0xffd166,
      sweep: 0xd8b07a,
      combo: 0x7cf57c,
      portal: 0xb18cff,
    };
    animateBoardChanges(before, jokerColor[joker.type], jokerMode[joker.type]);
    if (joker.type === 'shield' || joker.type === 'reverse' || joker.type === 'extra-move') {
      const metrics = getMetrics();
      spawnExpandingRing(
        metrics.startX + metrics.boardWidth / 2,
        metrics.startY + metrics.boardHeight / 2,
        jokerColor[joker.type],
        Math.max(metrics.boardWidth, metrics.boardHeight) * 0.62,
        700
      );
    }
    vibrate([14, 24, 14]);
  } else {
    sfx.invalid();
    announceEffect(joker.icon, joker.name, result.message, 0xff8888, 1500);
  }
  const holdMs = joker.type === 'extra-move' && result.success ? 3200 : 2600;
  setStatus(
    joker.type === 'extra-move' && result.success
      ? t('scene.status.extraMoveActive')
      : result.message,
    result.success ? 0x7cf57c : 0xff8888,
    holdMs
  );
  drawBoard();
  refreshHud();
  checkGameState();
  return result.success;
}

async function onWatchAdForJoker(): Promise<void> {
  if (isAnimating || levelTransitioning || currentOverlay !== 'none') return;
  if (adRewardInFlight) return;
  if (adRewardUsedThisLevel) {
    setStatus(t('scene.status.adRewardUsedOnce'), 0xffaa66);
    sfx.invalid();
    return;
  }
  adRewardInFlight = true;
  adButton.setEnabled(false);
  setStatus(t('scene.status.adLoading'));
  try {
    const ok = await adProvider.showRewarded('joker');
    if (ok) {
      adRewardUsedThisLevel = true;
      statsStore.bump('adsWatched');
      analyticsQueue.track('ad_reward', {});
      const joker = jokerDeck.rewardOne();
      if (joker) {
        freeJokers.add(joker.type);
        usedJokers.delete(joker.type);
        setStatus(t('scene.status.adJokerFree', { icon: joker.icon, name: joker.name }), 0x7cf57c);
      } else {
        setStatus(t('scene.status.jokerReadyStatus'), 0x7cf57c);
      }
      refreshHud();
      if (joker) highlightJokerButton(joker.type, 'gain');
    } else {
      setStatus(t('scene.status.adIncomplete'), 0xffaa66);
      adButton.setEnabled(true);
    }
  } finally {
    adRewardInFlight = false;
  }
}

function undoMove(): void {
  if (isAnimating || levelTransitioning || currentOverlay !== 'none' || isCountdownActive() || solutionPlaying || solutionFinished) return;
  clearPendingJokerTarget();
  if (board.undo()) {
    cancelPendingChaos();
    undoCount++;
    const undone = runMoveLog.pop();
    if (undone) runUndoneMoves.push(undone);
    statsStore.bump('undos');
    comboStreak = 0;
    selectedTile = null;
    freezeAt = null;
    giftHole = null;
    sfx.undo();
    drawBoard();
    refreshHud();
    setStatus(t('scene.status.undone'));
  }
}

function redoMove(): void {
  if (isAnimating || levelTransitioning || currentOverlay !== 'none' || isCountdownActive()) return;
  clearPendingJokerTarget();
  if (board.redo()) {
    cancelPendingChaos();
    const redone = runUndoneMoves.pop();
    if (redone) runMoveLog.push(redone);
    comboStreak = 0;
    selectedTile = null;
    freezeAt = null;
    giftHole = null;
    sfx.undo();
    drawBoard();
    refreshHud();
    setStatus(t('scene.status.redone'));
  }
}

function addEventListeners(): void {
  app.canvas.addEventListener('pointerdown', onBoardPointerDown);
  app.canvas.addEventListener('pointermove', onBoardPointerMove);
  app.canvas.addEventListener('pointerup', onBoardPointerUp);
  app.canvas.addEventListener('pointercancel', onBoardPointerCancel);

  // Music may only start after a real user gesture (autoplay policy);
  // every gesture retries the idempotent start.
  window.addEventListener('pointerdown', () => startMusic());
  window.addEventListener('keydown', () => startMusic());

  window.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (!handleNativeBack()) hideKeyboardCursor();
    }

    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();

    const target = e.target as HTMLElement | null;
    const typing = target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA';
    if (key === 'm' && !mod && !typing) {
      setSoundEnabled(!isSoundEnabled());
      if (isSoundEnabled()) sfx.click();
      setStatus(isSoundEnabled() ? t('scene.status.soundOn') : t('scene.status.soundOff'));
    }

    if (mod && key === 'z' && !e.shiftKey) {
      e.preventDefault();
      undoMove();
    }

    if (mod && (key === 'y' || (key === 'z' && e.shiftKey))) {
      e.preventDefault();
      redoMove();
    }

    // Desktop keyboard play: arrows/WASD move the cursor, Enter/Space acts
    // on the cursor cell (same paths as pointer taps). Skipped while typing
    // or when modifier shortcuts are in play.
    if (!typing && !mod && !menuMode && currentOverlay === 'none' && !isCountdownActive()) {
      const dirs: Record<string, [number, number]> = {
        arrowup: [0, -1],
        w: [0, -1],
        arrowdown: [0, 1],
        s: [0, 1],
        arrowleft: [-1, 0],
        a: [-1, 0],
        arrowright: [1, 0],
        d: [1, 0],
      };
      const dir = dirs[key];
      if (dir) {
        e.preventDefault();
        moveKeyboardCursor(dir[0], dir[1]);
      } else if (e.key === 'Enter' || (e.key === ' ' && (target === document.body || target === app.canvas))) {
        e.preventDefault();
        activateKeyboardCursor();
      }
    }
  });
}

const CLOSABLE_OVERLAYS: string[] = [
  'map',
  'shop',
  'leaderboard',
  'daily',
  'achievements',
  'settings',
  'missions',
  'joker-info',
];

/**
 * Android back button (Capacitor) and Escape share one path: close a
 * closable panel, else clear the selection. Returns true when handled;
 * false lets the native shell exit the app.
 */
export function handleNativeBack(): boolean {
  if (menuMode) return false;
  if (pendingJokerTarget) {
    cancelJokerTargeting();
    return true;
  }
  if (CLOSABLE_OVERLAYS.includes(currentOverlay)) {
    closeOverlay();
    return true;
  }
  if (selectedTile) {
    clearSelection();
    return true;
  }
  return false;
}

export function setAdProvider(provider: AdProvider): void {
  adProvider = provider;
}

/** Resize the renderer on demand; useful for layout checks and embedded hosts. */
export function resizeGame(width: number, height: number): void {
  app.renderer.resize(width, height);
  applyLayout(true);
}

/** Expose HUD button geometry for automated layout checks. */
export function getUiDebug() {
  const describe = (button: UIButton) => {
    const bounds = button.getBounds();
    return {
      x: button.x,
      y: button.y,
      worldX: Math.round(bounds.x),
      worldY: Math.round(bounds.y),
      width: button.width,
      height: button.height,
      eventMode: button.eventMode,
      interactiveChildren: button.interactiveChildren,
      visible: button.visible,
    };
  };
  return {
    undo: describe(undoButton),
    restart: describe(restartButton),
    map: describe(mapButton),
    shop: describe(shopButton),
    menu: describe(menuButton),
    scenario: describe(scenarioButton),
    hint: describe(hintButton),
    solution: describe(solutionButton),
    hudTexts: (() => {
      const describeText = (text: PIXI.Text) => {
        const bounds = text.getBounds();
        return {
          x: Math.round(bounds.x),
          y: Math.round(bounds.y),
          width: Math.round(bounds.width),
          height: Math.round(bounds.height),
        };
      };
      return {
        chapter: describeText(chapterText),
        season: describeText(seasonText),
        info: describeText(infoText),
        coin: describeText(coinText),
        target: describeText(targetText),
      };
    })(),
    ad: describe(adButton),
    jokers: jokerContainer.children
      .filter((child): child is UIButton => child instanceof UIButton)
      .map(button => ({ ...describe(button), label: button.labelText.text })),
    roundPanel: (() => {
      if (!board || !app || currentBoardShape() !== 'round') return null;
      const metrics = getMetrics();
      const cellPlate =
        metrics.tileSize - Math.max(2, Math.round(metrics.tileSize * 0.08));
      const cx = metrics.startX + metrics.boardWidth / 2;
      const cy = metrics.startY + metrics.boardHeight / 2;
      let extent = 0;
      for (const tile of board.tiles) {
        const px = metrics.startX + tile.position.x * metrics.step + metrics.tileSize / 2;
        const py = metrics.startY + tile.position.y * metrics.step + metrics.tileSize / 2;
        extent = Math.max(extent, Math.hypot(px - cx, py - cy) + cellPlate / 2);
      }
      const radius = extent + Math.max(8, Math.round(metrics.tileSize * 0.22));
      return {
        cx: Math.round(cx),
        cy: Math.round(cy),
        radius: Math.round(radius),
        extent: Math.round(extent),
        margin: Math.round(radius - extent),
        top: Math.round(cy - radius),
        bottom: Math.round(cy + radius),
        left: Math.round(cx - radius),
        right: Math.round(cx + radius),
        screenWidth: app.screen.width,
        screenHeight: app.screen.height,
      };
    })(),
    countdown: {
      visible: countdownLayer.visible,
      active: isCountdownActive(),
      number: countdownNumber.text,
      title: countdownTitle.text,
      slogan: countdownSlogan.text,
      sloganFontSize: countdownSlogan.style.fontSize,
      sloganWidth: Math.round(countdownSlogan.width),
      sloganHeight: Math.round(countdownSlogan.height),
      x: Math.round(countdownPanel.getBounds().x),
      y: Math.round(countdownPanel.getBounds().y),
      width: Math.round(countdownPanel.getBounds().width),
      height: Math.round(countdownPanel.getBounds().height),
    },
    feedback: {
      statusPinnedMs: Math.max(0, Math.round(statusPinnedUntil - performance.now())),
      hudInfo: infoText ? infoText.text : null,
      lastEffectAnimation,
      pendingChaosInMs: pendingChaosAt ? Math.max(0, Math.round(pendingChaosAt - performance.now())) : 0,
      pendingChaosOpening,
      hudCoins: coinText ? coinText.text : null,
      score: board && currentConfig ? currentScoreBreakdown(false) : null,
      comboStreak,
      bestComboStreak,
      soundEnabled: isSoundEnabled(),
      musicEnabled: isMusicEnabled(),
      musicPlaying: isMusicPlaying(),
      musicStyle: getMusicStyle(),
      musicMood: getMusicMood(),
      hintFreeRemaining: hintStore.freeRemaining(),
      tutorialPhase,
      missionsClaimable: missionsStore.claimableCount('daily', missionOptions()),
      missionsChestClaimed: missionsStore.isChestClaimed('daily'),
      missionsWeeklyClaimable: missionsStore.claimableCount('weekly', missionOptions()),
      seasonClaimable: missionsStore.nextClaimableSeasonTier(progressStore.totalStars()),
      targetText: targetText ? targetText.text : null,
      hudInfoFull: infoText ? infoText.text : null,
      announcement:
        lastAnnouncement && performance.now() - lastAnnouncement.at <= lastAnnouncement.life
          ? {
              icon: lastAnnouncement.icon,
              title: lastAnnouncement.title,
              detail: lastAnnouncement.detail,
            }
          : null,
      solution: {
        playing: solutionPlaying,
        finished: solutionFinished,
        index: solutionIndex,
        total: solutionMoves.length,
      },
      deadEnd: lastDeadEndVerdict,
      keyboardCursor: keyboardCursorVisible && keyboardCursor ? { ...keyboardCursor } : null,
      boardTheme: getBoardTheme(),
      cloud: getCloudStatus(),
      activeEffects: {
        shieldCharges,
        reverseCharges,
        extraMoveActive,
        freezeAt,
        giftHole,
      },
    },
    hudEventMode: hudRoot.eventMode,
    overlayEventMode: overlayLayer.eventMode,
    effects: effectLayer.children.map(child => {
      const bounds = child.getBounds();
      return {
        kind: child.constructor.name,
        x: Math.round(bounds.x),
        y: Math.round(bounds.y),
        width: Math.round(bounds.width),
        height: Math.round(bounds.height),
      };
    }),
    overlay: overlayLayer.children.map(child => {
      const bounds = child.getBounds();
      return {
        kind: child.constructor.name,
        text: child instanceof PIXI.Text ? child.text : null,
        label: child instanceof UIButton ? child.labelText.text : null,
        x: Math.round(bounds.x),
        y: Math.round(bounds.y),
        width: Math.round(bounds.width),
        height: Math.round(bounds.height),
      };
    }),
  };
}

/** Lightweight state snapshot for automated checks and debugging. */
export function getDebugState() {
  return {
    chapter: currentChapter,
    duel: { dateKey: duelDateKey, targetScore: duelTargetScore },
    config: currentConfig
      ? {
          passLimit: currentConfig.passLimit,
          timeLimit: currentConfig.timeLimit,
          chaosLevel: currentConfig.chaosLevel,
        }
      : null,
    pegs: board ? board.getRemainingPegs() : null,
    tiles: board
      ? board.tiles.map(tile => ({
          x: tile.position.x,
          y: tile.position.y,
          type: tile.type,
        }))
      : [],
    selected: selectedTile
      ? { x: selectedTile.position.x, y: selectedTile.position.y, type: selectedTile.type }
      : null,
    animating: isAnimating,
    transition: levelTransitioning,
    countdown: Math.ceil(countdownRemainingMs / 1000),
    overlay: currentOverlay,
    menuMode,
    profile: { name: profileStore.name, displayName: profileStore.displayName, hasName: profileStore.hasName() },
    leaderboard: { count: leaderboardStore.size, top: leaderboardStore.top(3) },
    status: statusText ? statusText.text : null,
    history: board ? { index: board.moveIndex, length: board.moveHistory.length } : null,
    screen: app ? { width: app.screen.width, height: app.screen.height } : null,
    layout: board && app ? getMetrics() : null,
    jokers: jokerDeck
      ? jokerDeck.getAll().map(j => ({
          type: j.type,
          activated: j.activated,
          owned: economyStore.getInventory(j.type),
        }))
      : [],
    jokerInfo: jokerInfoJoker
      ? {
          type: jokerInfoJoker.type,
          used: usedJokers.has(jokerInfoJoker.type),
          owned: economyStore.getInventory(jokerInfoJoker.type),
          free: freeJokers.has(jokerInfoJoker.type),
          demo: jokerDemo ? jokerDemo.getStatus() : null,
          demoCells: jokerDemo ? jokerDemo.getCells() : null,
        }
      : null,
    jokerEffects: { shieldCharges, reverseCharges, extraMoveActive },
    economy: { coins: economyStore.coins },
    progress: {
      unlocked: progressStore.unlockedChapter,
      totalStars: progressStore.totalStars(),
      totalBestScore: progressStore.totalBestScore(),
      xp: progressStore.xp,
      level: progressStore.playerLevel,
      title: playerTitleForLevel(progressStore.playerLevel),
      xpForNextLevel: xpRequiredForLevel(progressStore.playerLevel + 1),
    },
    score: board && currentConfig ? currentScoreBreakdown(false) : null,
    soundEnabled: isSoundEnabled(),
    music: { enabled: isMusicEnabled(), playing: isMusicPlaying(), style: getMusicStyle(), mood: getMusicMood() },
    tutorial: { phase: tutorialPhase, onboardingSeen: isOnboardingSeen() },
    hints: {
      freeRemaining: hintStore.freeRemaining(),
      coinCost: HINT_COIN_COST,
      suggestion: board && !menuMode ? suggestMove(board, freezeAt) : null,
    },
    missions: {
      claimable: missionsStore.claimableCount('daily', missionOptions()),
      weeklyClaimable: missionsStore.claimableCount('weekly', missionOptions()),
      chestClaimed: missionsStore.isChestClaimed('daily'),
      weeklyChestClaimed: missionsStore.isChestClaimed('weekly'),
      daily: getDailyMissions(localDateKey(), missionOptions()).map(def => ({
        id: def.id,
        metric: def.metric,
        target: def.target,
        rewardCoins: def.rewardCoins,
        progress: missionsStore.rawProgress('daily', def.metric),
        complete: missionsStore.isComplete('daily', def),
        claimed: missionsStore.isClaimed('daily', def),
      })),
      weekly: getWeeklyMissions(undefined, missionOptions()).map(def => ({
        id: def.id,
        metric: def.metric,
        target: def.target,
        rewardCoins: def.rewardCoins,
        progress: missionsStore.rawProgress('weekly', def.metric),
        complete: missionsStore.isComplete('weekly', def),
        claimed: missionsStore.isClaimed('weekly', def),
      })),
      dailyChestReward: DAILY_CHEST_REWARD,
      weeklyChestReward: WEEKLY_CHEST_REWARD,
      season: {
        claimedTiers: missionsStore.claimedSeasonTiers(),
        reachedTier: missionsStore.seasonTierReached(progressStore.totalStars()),
        nextClaimable: missionsStore.nextClaimableSeasonTier(progressStore.totalStars()),
      },
      pendingComeback,
    },
    stats: statsStore.snapshot(),
    achievements: { unlocked: achievementsStore.size, total: ACHIEVEMENTS.length },
    analytics: { events: analyticsQueue.size, counts: analyticsQueue.counts() },
    daily: {
      mode: dailyMode,
      date: dailyDateKey,
      scenario: dailyScenario
        ? {
            id: dailyScenario.id,
            name: scenarioName(dailyScenario),
            passLimit: dailyScenario.passLimit,
            timeLimit: dailyScenario.timeLimit,
            chaosLevel: dailyScenario.chaosLevel,
            allowJokers: dailyScenario.allowJokers,
          }
        : null,
      record: dailyDateKey ? dailyStore.getRecord(dailyDateKey) : null,
      streak: dailyStore.streak,
      wins: dailyStore.wins,
      rewardEarned: dailyRewardEarned,
      freezes: dailyStore.freezes,
      freezeMax: STREAK_FREEZE_MAX,
      freezePrice: STREAK_FREEZE_PRICE,
    },
    result: lastLevelResult,
    timeLeft,
    freezeAt,
    giftHole,
    validMoves: board
      ? board.getValidMoves().map(m => ({
          from: { x: m.from.position.x, y: m.from.position.y },
          to: { x: m.to.position.x, y: m.to.position.y },
        }))
      : [],
  };
}

