import { create } from 'zustand';
import {
  CourtSpec,
  CourtStandardId,
  DefenseScheme,
  InteractionTool,
  OffenseTask,
  PlayerConfig,
  ScreenDefense,
  SimMode,
  SimWorld,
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
import { createInitialWorld, stepWorld } from '../engine/simulation';

function clonePlayers(players: PlayerConfig[]): PlayerConfig[] {
  return players.map((p) => ({
    ...p,
    startPos: { ...p.startPos },
    route: p.route.map((pt) => ({ ...pt })),
  }));
}

interface SimStore {
  court: CourtSpec;
  scaleOnCourtSwitch: boolean;
  unit: UnitSystem;

  activePresetId: string;
  teachingSteps: string[];
  activeTeachingStep: number;

  players: PlayerConfig[];
  ballHolderId: string;
  defenseScheme: DefenseScheme;
  screenDefense: ScreenDefense;
  simMode: SimMode;

  tool: InteractionTool;
  selectedPlayerId: string | null;

  isPlaying: boolean;
  playbackSpeed: number;
  world: SimWorld;

  showRoutes: boolean;
  showDefenseLinks: boolean;
  showOpenness: boolean;
  showTrails: boolean;
  showGrid: boolean;

  // Actions
  setCourtStandard: (id: CourtStandardId) => void;
  updateCustomCourt: (partial: Partial<CourtSpec>) => void;
  setScaleOnCourtSwitch: (v: boolean) => void;
  setUnit: (u: UnitSystem) => void;

  loadPreset: (presetId: string) => void;
  setActiveTeachingStep: (idx: number) => void;

  setTool: (tool: InteractionTool) => void;
  selectPlayer: (id: string | null) => void;

  movePlayerStartPos: (id: string, pos: Vec2) => void;
  updatePlayer: (id: string, patch: Partial<PlayerConfig>) => void;
  setPlayerTask: (id: string, task: OffenseTask) => void;
  setPlayerRoute: (id: string, route: Vec2[], endsWithScreen: boolean) => void;
  setPlayerPass: (fromId: string, toId: string | undefined) => void;
  clearPlayerRoute: (id: string) => void;
  clearAllRoutes: () => void;
  setBallHolder: (id: string) => void;

  setDefenseScheme: (s: DefenseScheme) => void;
  setScreenDefense: (s: ScreenDefense) => void;
  setSimMode: (m: SimMode) => void;

  play: () => void;
  pause: () => void;
  togglePlay: () => void;
  resetSim: () => void;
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

export const useSimStore = create<SimStore>((set, get) => ({
  court: defaultCourt,
  scaleOnCourtSwitch: false,
  unit: 'm',

  activePresetId: defaultPreset.id,
  teachingSteps: defaultPreset.teachingSteps,
  activeTeachingStep: 0,

  players: defaultPlayers,
  ballHolderId: defaultPreset.ballHolderId,
  defenseScheme: defaultPreset.defenseScheme,
  screenDefense: defaultPreset.screenDefense,
  simMode: 'script_then_react',

  tool: 'select',
  selectedPlayerId: 'o1',

  isPlaying: false,
  playbackSpeed: 1,
  world: createInitialWorld(defaultPlayers, defaultPreset.ballHolderId, defaultCourt),

  showRoutes: true,
  showDefenseLinks: false,
  showOpenness: true,
  showTrails: true,
  showGrid: false,

  setCourtStandard: (id) => {
    const state = get();
    const nextCourt =
      id === 'CUSTOM' ? createCustomCourtSpec() : COURT_SPECS[id];

    const updatedPlayers = state.players.map((p) => {
      const transform = (pt: Vec2) =>
        state.scaleOnCourtSwitch
          ? scalePosBetweenCourts(pt, state.court, nextCourt)
          : clampToCourt(pt, nextCourt);
      return {
        ...p,
        startPos: transform(p.startPos),
        route: p.route.map(transform),
      };
    });

    const nextUnit: UnitSystem = id === 'NBA' || id === 'NCAA' || id === 'NFHS' ? 'ft' : 'm';

    set({
      court: nextCourt,
      unit: nextUnit,
      players: updatedPlayers,
      isPlaying: false,
      world: createInitialWorld(updatedPlayers, state.ballHolderId, nextCourt),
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
      route: p.route.map((pt) => clampToCourt(pt, nextCourt)),
    }));
    set({
      court: nextCourt,
      players: updatedPlayers,
      isPlaying: false,
      world: createInitialWorld(updatedPlayers, state.ballHolderId, nextCourt),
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
      route: p.route.map((pt) => clampToCourt(pt, state.court)),
    }));
    set({
      activePresetId: preset.id,
      teachingSteps: preset.teachingSteps,
      activeTeachingStep: 0,
      players: nextPlayers,
      ballHolderId: preset.ballHolderId,
      defenseScheme: preset.defenseScheme,
      screenDefense: preset.screenDefense,
      isPlaying: false,
      selectedPlayerId: preset.ballHolderId,
      world: createInitialWorld(nextPlayers, preset.ballHolderId, state.court),
    });
  },

  setActiveTeachingStep: (idx) => set({ activeTeachingStep: idx }),

  setTool: (tool) => set({ tool }),
  selectPlayer: (id) => set({ selectedPlayerId: id }),

  movePlayerStartPos: (id, rawPos) => {
    const state = get();
    const clamped = clampToCourt(rawPos, state.court);
    const nextPlayers = state.players.map((p) => {
      if (p.id !== id) return p;
      const dx = clamped.x - p.startPos.x;
      const dy = clamped.y - p.startPos.y;
      const shiftedRoute =
        p.route.length > 0
          ? p.route.map((pt, i) =>
              i === 0 ? clamped : clampToCourt({ x: pt.x + dx, y: pt.y + dy }, state.court)
            )
          : [];
      return { ...p, startPos: clamped, route: shiftedRoute };
    });

    set({
      players: nextPlayers,
      isPlaying: false,
      world: createInitialWorld(nextPlayers, state.ballHolderId, state.court),
    });
  },

  updatePlayer: (id, patch) => {
    const state = get();
    const nextPlayers = state.players.map((p) => (p.id === id ? { ...p, ...patch } : p));
    set({
      players: nextPlayers,
      world: state.isPlaying
        ? state.world
        : createInitialWorld(nextPlayers, state.ballHolderId, state.court),
    });
  },

  setPlayerTask: (id, task) => {
    get().updatePlayer(id, { offenseTask: task });
  },

  setPlayerRoute: (id, route, endsWithScreen) => {
    const state = get();
    const nextPlayers = state.players.map((p) =>
      p.id === id ? { ...p, route, endsWithScreen } : p
    );
    set({
      players: nextPlayers,
      isPlaying: false,
      world: createInitialWorld(nextPlayers, state.ballHolderId, state.court),
    });
  },

  setPlayerPass: (fromId, toId) => {
    const state = get();
    const nextPlayers = state.players.map((p) =>
      p.id === fromId ? { ...p, scriptedPassToId: toId } : p
    );
    set({
      players: nextPlayers,
      isPlaying: false,
      world: createInitialWorld(nextPlayers, state.ballHolderId, state.court),
    });
  },

  clearPlayerRoute: (id) => {
    const state = get();
    const nextPlayers = state.players.map((p) =>
      p.id === id
        ? { ...p, route: [], endsWithScreen: false, scriptedPassToId: undefined }
        : p
    );
    set({
      players: nextPlayers,
      isPlaying: false,
      world: createInitialWorld(nextPlayers, state.ballHolderId, state.court),
    });
  },

  clearAllRoutes: () => {
    const state = get();
    const nextPlayers = state.players.map((p) => ({
      ...p,
      route: [],
      endsWithScreen: false,
      scriptedPassToId: undefined,
    }));
    set({
      players: nextPlayers,
      isPlaying: false,
      world: createInitialWorld(nextPlayers, state.ballHolderId, state.court),
    });
  },

  setBallHolder: (id) => {
    const state = get();
    set({
      ballHolderId: id,
      isPlaying: false,
      world: createInitialWorld(state.players, id, state.court),
    });
  },

  setDefenseScheme: (s) => {
    const state = get();
    set({
      defenseScheme: s,
      isPlaying: false,
      world: createInitialWorld(state.players, state.ballHolderId, state.court),
    });
  },

  setScreenDefense: (s) => set({ screenDefense: s }),
  setSimMode: (m) => set({ simMode: m }),

  play: () => {
    const state = get();
    if (state.world.phase === 'finished') {
      set({
        world: createInitialWorld(state.players, state.ballHolderId, state.court),
        isPlaying: true,
      });
    } else {
      set({ isPlaying: true });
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

  resetSim: () => {
    const state = get();
    set({
      isPlaying: false,
      world: createInitialWorld(state.players, state.ballHolderId, state.court),
    });
  },

  stepSim: (dt) => {
    const state = get();
    const world = state.world;
    stepWorld(
      world,
      state.players,
      state.court,
      state.defenseScheme,
      state.screenDefense,
      state.simMode,
      dt * state.playbackSpeed
    );
    set({
      world: { ...world },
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
        ballHolderId: s.ballHolderId,
        players: s.players,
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
      const nextBall = parsed.ballHolderId ?? 'o1';
      set({
        court: nextCourt,
        players: nextPlayers,
        ballHolderId: nextBall,
        defenseScheme: parsed.defenseScheme ?? 'man_to_man',
        screenDefense: parsed.screenDefense ?? 'drop',
        isPlaying: false,
        world: createInitialWorld(nextPlayers, nextBall, nextCourt),
      });
      return true;
    } catch {
      return false;
    }
  },
}));
