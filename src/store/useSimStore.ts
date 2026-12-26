import { create } from 'zustand';
import {
  CourtSpec,
  CourtStandardId,
  DefenseOrders,
  DefenseScheme,
  InteractionTool,
  OffenseTask,
  PlayerConfig,
  PlayStep,
  ScreenDefense,
  SimMode,
  SimWorld,
  StepPlayerAction,
  UnitSystem,
  Vec2,
} from '../types/basketball';
import {
  COURT_SPECS,
  clampToCourt,
  createCustomCourtSpec,
  scalePosBetweenCourts,
} from '../data/courtSpecs';
import { PLAY_PRESETS } from '../data/playPresets';
import {
  assignShooter,
  createInitialWorld,
  getStepStartSnapshot,
  stepWorld,
} from '../engine/simulation';
import { DT } from '../engine/duel';
import { seededRandom } from '../engine/math';
import { Language, TRANSLATIONS } from '../i18n/translations';

function clonePlayers(players: PlayerConfig[]): PlayerConfig[] {
  return players.map((p) => ({
    ...p,
    startPos: { ...p.startPos },
  }));
}

function cloneSteps(steps: PlayStep[]): PlayStep[] {
  return steps.map((s) => ({
    ...s,
    actions: Object.fromEntries(
      Object.entries(s.actions).map(([pid, act]) => [
        pid,
        {
          ...act,
          route: act.route.map((pt) => ({ ...pt })),
        },
      ])
    ),
  }));
}

export type PanelTab = 'player' | 'defense' | 'steps' | 'settings';

interface SimStore {
  language: Language;
  court: CourtSpec;
  scaleOnCourtSwitch: boolean;
  unit: UnitSystem;

  activePresetId: string;
  players: PlayerConfig[];
  steps: PlayStep[];
  activeStepIndex: number;

  ballHolderId: string;
  defenseScheme: DefenseScheme;
  screenDefense: ScreenDefense;
  defenseOrders: DefenseOrders;
  /** Two-player match rules: scripted passes can be stolen and the shot clock runs */
  match: boolean;
  simMode: SimMode;

  tool: InteractionTool;
  selectedPlayerId: string | null;

  /** Settings panel. Always visible on desktop; opens over the lower half on phones. */
  panelTab: PanelTab;
  panelOpen: boolean;

  isPlaying: boolean;
  playbackSpeed: number;
  world: SimWorld;

  showRoutes: boolean;
  showDefenseLinks: boolean;
  showOpenness: boolean;
  showTrails: boolean;
  showGrid: boolean;

  // Court & Preset
  setLanguage: (lang: Language) => void;
  setCourtStandard: (id: CourtStandardId) => void;
  updateCustomCourt: (partial: Partial<CourtSpec>) => void;
  setScaleOnCourtSwitch: (v: boolean) => void;
  setUnit: (u: UnitSystem) => void;
  loadPreset: (presetId: string) => void;

  // Multi-Step Timeline
  selectStep: (index: number) => void;
  addStep: () => void;
  deleteStep: (index: number) => void;
  updateStepMeta: (index: number, patch: { name?: string; note?: string }) => void;

  // Interaction & Player Config
  openPanel: (tab: PanelTab) => void;
  closePanel: () => void;
  setTool: (tool: InteractionTool) => void;
  selectPlayer: (id: string | null) => void;
  movePlayerInActiveStep: (id: string, pos: Vec2) => void;
  updatePlayer: (id: string, patch: Partial<PlayerConfig>) => void;
  setPlayerTask: (id: string, task: OffenseTask) => void;

  // Active Step Player Actions
  setStepPlayerRoute: (id: string, route: Vec2[], endsWithScreen: boolean) => void;
  setStepPlayerPass: (fromId: string, toId: string | undefined) => void;
  /** Makes a player shoot in this step (after running `route`, if given), or not */
  setStepPlayerShot: (id: string, shoot: boolean, route?: Vec2[]) => void;
  setStepPlayerDelay: (id: string, delay: number) => void;
  clearStepPlayerAction: (id: string) => void;
  clearActiveStepActions: () => void;
  setBallHolder: (id: string) => void;

  // Tactics & Sim Controls
  setDefenseScheme: (s: DefenseScheme) => void;
  setScreenDefense: (s: ScreenDefense) => void;
  setDefenseOrders: (orders: DefenseOrders) => void;
  setSimMode: (m: SimMode) => void;

  play: () => void;
  pause: () => void;
  togglePlay: () => void;
  /** The same seed always plays out the same way */
  resetSim: (toStepZero?: boolean, seed?: number) => void;
  stepSim: (dt: number) => void;
  setPlaybackSpeed: (speed: number) => void;

  toggleOverlay: (
    key: 'showRoutes' | 'showDefenseLinks' | 'showOpenness' | 'showTrails' | 'showGrid'
  ) => void;

  exportPlayJson: () => string;
  importPlayJson: (raw: string) => boolean;
}

const defaultPreset = PLAY_PRESETS[0];
const defaultCourt = COURT_SPECS.FIBA;
const defaultPlayers = clonePlayers(defaultPreset.players);
const defaultSteps = cloneSteps(defaultPreset.steps);

function getInitialLanguage(): Language {
  try {
    const saved = localStorage.getItem('courtcraft-lang');
    if (saved === 'en' || saved === 'zh') return saved;
  } catch {
    // ignore
  }
  return 'en';
}

/** Time not yet simulated, shorter than one step */
let pendingTime = 0;

export const useSimStore = create<SimStore>((set, get) => ({
  language: getInitialLanguage(),
  court: defaultCourt,
  scaleOnCourtSwitch: false,
  unit: 'm',

  activePresetId: defaultPreset.id,
  players: defaultPlayers,
  steps: defaultSteps,
  activeStepIndex: 0,

  ballHolderId: defaultPreset.ballHolderId,
  defenseScheme: defaultPreset.defenseScheme,
  screenDefense: defaultPreset.screenDefense,
  defenseOrders: {},
  match: false,
  simMode: 'script_then_react',

  tool: 'select',
  selectedPlayerId: 'o2',

  panelTab: 'player',
  panelOpen: false,

  isPlaying: false,
  playbackSpeed: 1,
  world: createInitialWorld(defaultPlayers, defaultSteps, defaultPreset.ballHolderId, defaultCourt, 0),

  showRoutes: true,
  showDefenseLinks: false,
  showOpenness: true,
  showTrails: true,
  showGrid: false,

  setLanguage: (lang) => {
    try {
      localStorage.setItem('courtcraft-lang', lang);
    } catch {
      // ignore
    }
    set({ language: lang });
  },

  setCourtStandard: (id) => {
    const state = get();
    const nextCourt = id === 'CUSTOM' ? createCustomCourtSpec() : COURT_SPECS[id];
    const transform = (pt: Vec2) =>
      state.scaleOnCourtSwitch
        ? scalePosBetweenCourts(pt, state.court, nextCourt)
        : clampToCourt(pt, nextCourt);

    const updatedPlayers = state.players.map((p) => ({
      ...p,
      startPos: transform(p.startPos),
    }));
    const updatedSteps = state.steps.map((s) => ({
      ...s,
      actions: Object.fromEntries(
        Object.entries(s.actions).map(([pid, act]) => [
          pid,
          { ...act, route: act.route.map(transform) },
        ])
      ),
    }));

    const nextUnit: UnitSystem = id === 'NBA' || id === 'NCAA' || id === 'NFHS' ? 'ft' : 'm';

    set({
      court: nextCourt,
      unit: nextUnit,
      players: updatedPlayers,
      steps: updatedSteps,
      isPlaying: false,
      world: createInitialWorld(
        updatedPlayers,
        updatedSteps,
        state.ballHolderId,
        nextCourt,
        state.activeStepIndex
      ),
    });
  },

  updateCustomCourt: (partial) => {
    const state = get();
    const nextCourt: CourtSpec = {
      ...state.court,
      ...partial,
      id: 'CUSTOM',
      name: 'Custom Court',
      shortName: 'Custom',
    };
    const updatedPlayers = state.players.map((p) => ({
      ...p,
      startPos: clampToCourt(p.startPos, nextCourt),
    }));
    const updatedSteps = state.steps.map((s) => ({
      ...s,
      actions: Object.fromEntries(
        Object.entries(s.actions).map(([pid, act]) => [
          pid,
          { ...act, route: act.route.map((pt) => clampToCourt(pt, nextCourt)) },
        ])
      ),
    }));
    set({
      court: nextCourt,
      players: updatedPlayers,
      steps: updatedSteps,
      isPlaying: false,
      world: createInitialWorld(
        updatedPlayers,
        updatedSteps,
        state.ballHolderId,
        nextCourt,
        state.activeStepIndex
      ),
    });
  },

  setScaleOnCourtSwitch: (v) => set({ scaleOnCourtSwitch: v }),
  setUnit: (u) => set({ unit: u }),

  loadPreset: (presetId) => {
    const preset = PLAY_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const state = get();
    const nextPlayers = clonePlayers(preset.players).map((p) => ({
      ...p,
      startPos: clampToCourt(p.startPos, state.court),
    }));
    const nextSteps = cloneSteps(preset.steps).map((s) => ({
      ...s,
      actions: Object.fromEntries(
        Object.entries(s.actions).map(([pid, act]) => [
          pid,
          { ...act, route: act.route.map((pt) => clampToCourt(pt, state.court)) },
        ])
      ),
    }));
    set({
      activePresetId: preset.id,
      players: nextPlayers,
      steps: nextSteps,
      activeStepIndex: 0,
      ballHolderId: preset.ballHolderId,
      defenseScheme: preset.defenseScheme,
      screenDefense: preset.screenDefense,
      defenseOrders: {},
      isPlaying: false,
      selectedPlayerId: preset.ballHolderId,
      world: createInitialWorld(nextPlayers, nextSteps, preset.ballHolderId, state.court, 0),
    });
  },

  selectStep: (index) => {
    const state = get();
    const clamped = Math.max(0, Math.min(index, state.steps.length - 1));
    set({
      activeStepIndex: clamped,
      isPlaying: false,
      world: createInitialWorld(
        state.players,
        state.steps,
        state.ballHolderId,
        state.court,
        clamped
      ),
    });
  },

  addStep: () => {
    const state = get();
    const t = TRANSLATIONS[state.language];
    const nextNum = state.steps.length + 1;
    const newStep: PlayStep = {
      id: `step-${Date.now()}`,
      name: t.newStepName(nextNum),
      note: t.newStepNote(nextNum),
      actions: {},
    };
    const nextSteps = [...state.steps, newStep];
    const nextIdx = nextSteps.length - 1;
    set({
      steps: nextSteps,
      activeStepIndex: nextIdx,
      isPlaying: false,
      world: createInitialWorld(
        state.players,
        nextSteps,
        state.ballHolderId,
        state.court,
        nextIdx
      ),
    });
  },

  deleteStep: (index) => {
    const state = get();
    if (state.steps.length <= 1) return;
    const nextSteps = state.steps.filter((_, i) => i !== index);
    const nextIdx = Math.min(state.activeStepIndex, nextSteps.length - 1);
    set({
      steps: nextSteps,
      activeStepIndex: nextIdx,
      isPlaying: false,
      world: createInitialWorld(
        state.players,
        nextSteps,
        state.ballHolderId,
        state.court,
        nextIdx
      ),
    });
  },

  updateStepMeta: (index, patch) => {
    const state = get();
    const nextSteps = state.steps.map((s, i) =>
      i === index ? { ...s, id: `custom-${s.id}`, ...patch } : s
    );
    set({ steps: nextSteps });
  },

  openPanel: (panelTab) => set({ panelTab, panelOpen: true }),
  closePanel: () => set({ panelOpen: false }),
  setTool: (tool) => set({ tool }),
  selectPlayer: (id) => set({ selectedPlayerId: id }),

  movePlayerInActiveStep: (id, rawPos) => {
    const state = get();
    const clamped = clampToCourt(rawPos, state.court);

    if (state.activeStepIndex === 0) {
      // In Step 1, dragging repositions the player's starting formation
      const prevPlayer = state.players.find((p) => p.id === id);
      const dx = prevPlayer ? clamped.x - prevPlayer.startPos.x : 0;
      const dy = prevPlayer ? clamped.y - prevPlayer.startPos.y : 0;

      const nextPlayers = state.players.map((p) =>
        p.id === id ? { ...p, startPos: clamped } : p
      );
      const nextSteps = state.steps.map((s, idx) => {
        if (idx !== 0) return s;
        const act = s.actions[id];
        if (!act || act.route.length < 2) return s;
        const shifted = act.route.map((pt, i) =>
          i === 0 ? clamped : clampToCourt({ x: pt.x + dx, y: pt.y + dy }, state.court)
        );
        return {
          ...s,
          actions: { ...s.actions, [id]: { ...act, route: shifted } },
        };
      });

      set({
        players: nextPlayers,
        steps: nextSteps,
        isPlaying: false,
        world: createInitialWorld(nextPlayers, nextSteps, state.ballHolderId, state.court, 0),
      });
      return;
    }

    // In Step 2+, dragging a player creates/updates a direct route to the dropped target!
    const snap = getStepStartSnapshot(
      state.players,
      state.steps,
      state.ballHolderId,
      state.activeStepIndex,
      state.court
    );
    const startPt = snap.positions[id] ?? clamped;
    const existing = state.steps[state.activeStepIndex]?.actions[id];
    const nextAction: StepPlayerAction = {
      ...existing,
      route: [startPt, clamped],
    };
    const nextSteps = state.steps.map((s, idx) =>
      idx === state.activeStepIndex
        ? { ...s, actions: { ...s.actions, [id]: nextAction } }
        : s
    );
    set({
      steps: nextSteps,
      isPlaying: false,
      world: createInitialWorld(
        state.players,
        nextSteps,
        state.ballHolderId,
        state.court,
        state.activeStepIndex
      ),
    });
  },

  updatePlayer: (id, patch) => {
    const state = get();
    const nextPlayers = state.players.map((p) => (p.id === id ? { ...p, ...patch } : p));
    set({
      players: nextPlayers,
      world: state.isPlaying
        ? state.world
        : createInitialWorld(
            nextPlayers,
            state.steps,
            state.ballHolderId,
            state.court,
            state.activeStepIndex
          ),
    });
  },

  setPlayerTask: (id, task) => {
    get().updatePlayer(id, { offenseTask: task });
  },

  setStepPlayerRoute: (id, route, endsWithScreen) => {
    const state = get();
    const idx = state.activeStepIndex;
    const prev = state.steps[idx]?.actions[id];
    const nextAction: StepPlayerAction = {
      ...prev,
      route,
      endsWithScreen,
    };
    const nextSteps = state.steps.map((s, i) =>
      i === idx ? { ...s, actions: { ...s.actions, [id]: nextAction } } : s
    );
    set({
      steps: nextSteps,
      isPlaying: false,
      world: createInitialWorld(state.players, nextSteps, state.ballHolderId, state.court, idx),
    });
  },

  setStepPlayerPass: (fromId, toId) => {
    const state = get();
    // Passes only go between teammates on offense
    const onOffense = (id: string) =>
      state.players.some((p) => p.id === id && p.team === 'offense');
    if (!onOffense(fromId) || (toId && (toId === fromId || !onOffense(toId)))) return;
    const idx = state.activeStepIndex;
    const prev = state.steps[idx]?.actions[fromId] ?? { route: [] };
    const nextAction: StepPlayerAction = {
      ...prev,
      passToId: toId,
      shoot: undefined, // a player either passes or shoots
    };
    const nextSteps = state.steps.map((s, i) =>
      i === idx ? { ...s, actions: { ...s.actions, [fromId]: nextAction } } : s
    );
    set({
      steps: nextSteps,
      isPlaying: false,
      world: createInitialWorld(state.players, nextSteps, state.ballHolderId, state.court, idx),
    });
  },

  setStepPlayerShot: (id, shoot, route) => {
    const state = get();
    const isOffense = (pid: string) =>
      state.players.some((p) => p.id === pid && p.team === 'offense');
    if (!isOffense(id)) return;
    const idx = state.activeStepIndex;
    const step = state.steps[idx];
    if (!step) return;

    let actions = step.actions;
    if (shoot) {
      if (route) {
        actions = { ...actions, [id]: { ...actions[id], route, endsWithScreen: false } };
      }
      const { ballHolderId } = getStepStartSnapshot(
        state.players, state.steps, state.ballHolderId, idx, state.court
      );
      actions = assignShooter(ballHolderId, actions, id, isOffense);
    } else if (actions[id]) {
      actions = { ...actions, [id]: { ...actions[id], shoot: undefined } };
    }
    const nextSteps = state.steps.map((s, i) => (i === idx ? { ...s, actions } : s));
    set({
      steps: nextSteps,
      isPlaying: false,
      world: createInitialWorld(state.players, nextSteps, state.ballHolderId, state.court, idx),
    });
  },

  setStepPlayerDelay: (id, delay) => {
    const state = get();
    const idx = state.activeStepIndex;
    const prev = state.steps[idx]?.actions[id] ?? { route: [] };
    const nextSteps = state.steps.map((s, i) =>
      i === idx ? { ...s, actions: { ...s.actions, [id]: { ...prev, delay } } } : s
    );
    set({ steps: nextSteps });
  },

  clearStepPlayerAction: (id) => {
    const state = get();
    const idx = state.activeStepIndex;
    const nextSteps = state.steps.map((s, i) => {
      if (i !== idx) return s;
      const copy = { ...s.actions };
      delete copy[id];
      return { ...s, actions: copy };
    });
    set({
      steps: nextSteps,
      isPlaying: false,
      world: createInitialWorld(state.players, nextSteps, state.ballHolderId, state.court, idx),
    });
  },

  clearActiveStepActions: () => {
    const state = get();
    const idx = state.activeStepIndex;
    const nextSteps = state.steps.map((s, i) => (i === idx ? { ...s, actions: {} } : s));
    set({
      steps: nextSteps,
      isPlaying: false,
      world: createInitialWorld(state.players, nextSteps, state.ballHolderId, state.court, idx),
    });
  },

  setBallHolder: (id) => {
    const state = get();
    set({
      ballHolderId: id,
      isPlaying: false,
      world: createInitialWorld(
        state.players,
        state.steps,
        id,
        state.court,
        state.activeStepIndex
      ),
    });
  },

  setDefenseScheme: (s) => {
    const state = get();
    set({
      defenseScheme: s,
      isPlaying: false,
      world: createInitialWorld(
        state.players,
        state.steps,
        state.ballHolderId,
        state.court,
        state.activeStepIndex
      ),
    });
  },

  setScreenDefense: (s) => set({ screenDefense: s }),
  setDefenseOrders: (defenseOrders) => set({ defenseOrders }),
  setSimMode: (m) => set({ simMode: m }),

  play: () => {
    const state = get();
    // On phones, playing folds the panel away so the whole court is visible
    set({ isPlaying: true, panelOpen: false });
    if (state.world.phase === 'finished') {
      set({
        world: createInitialWorld(
          state.players,
          state.steps,
          state.ballHolderId,
          state.court,
          state.activeStepIndex
        ),
      });
    }
  },

  pause: () => set({ isPlaying: false }),

  togglePlay: () => {
    const state = get();
    if (state.isPlaying) {
      state.pause();
    } else {
      state.play();
    }
  },

  resetSim: (toStepZero = false, seed) => {
    const state = get();
    const targetIdx = toStepZero ? 0 : state.activeStepIndex;
    set({
      activeStepIndex: targetIdx,
      isPlaying: false,
      world: createInitialWorld(
        state.players,
        state.steps,
        state.ballHolderId,
        state.court,
        targetIdx,
        seed === undefined ? undefined : seededRandom(seed)
      ),
    });
  },

  stepSim: (dt) => {
    const state = get();
    const world = state.world;
    // Fixed steps, so a possession does not depend on the screen's frame rate
    pendingTime = Math.min(pendingTime + dt * state.playbackSpeed, 0.25);
    while (pendingTime >= DT - 1e-9 && world.phase !== 'finished') {
      pendingTime -= DT;
      stepWorld(
        world,
        state.players,
        state.steps,
        state.court,
        state.defenseScheme,
        state.screenDefense,
        state.simMode,
        DT,
        state.defenseOrders,
        state.match
      );
    }
    set({
      world: { ...world },
      activeStepIndex:
        world.phase === 'scripted' ? world.currentStepIndex : state.activeStepIndex,
      isPlaying: world.phase === 'finished' ? false : state.isPlaying,
    });
  },

  setPlaybackSpeed: (speed) => set({ playbackSpeed: speed }),

  toggleOverlay: (key) => set((state) => ({ [key]: !state[key] })),

  exportPlayJson: () => {
    const s = get();
    return JSON.stringify(
      {
        court: s.court,
        defenseScheme: s.defenseScheme,
        screenDefense: s.screenDefense,
        defenseOrders: s.defenseOrders,
        ballHolderId: s.ballHolderId,
        players: s.players,
        steps: s.steps,
      },
      null,
      2
    );
  },

  importPlayJson: (raw) => {
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed.players) || parsed.players.length !== 10) {
        return false;
      }
      const nextCourt: CourtSpec = parsed.court ?? get().court;
      const nextPlayers: PlayerConfig[] = parsed.players;
      const nextSteps: PlayStep[] = Array.isArray(parsed.steps) && parsed.steps.length > 0
        ? parsed.steps
        : [{ id: 'step-1', name: '1. Action', note: '', actions: {} }];
      const nextBall = parsed.ballHolderId ?? 'o1';
      set({
        court: nextCourt,
        players: nextPlayers,
        steps: nextSteps,
        activeStepIndex: 0,
        ballHolderId: nextBall,
        defenseScheme: parsed.defenseScheme ?? 'man_to_man',
        screenDefense: parsed.screenDefense ?? 'drop',
        defenseOrders: parsed.defenseOrders ?? {},
        isPlaying: false,
        world: createInitialWorld(nextPlayers, nextSteps, nextBall, nextCourt, 0),
      });
      return true;
    } catch {
      return false;
    }
  },
}));
