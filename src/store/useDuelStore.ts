import { create } from 'zustand';
import { archetypePatch } from '../data/archetypes';
import { COURT_SPECS } from '../data/courtSpecs';
import { PLAY_PRESETS } from '../data/playPresets';
import { ballStartsOutside, expectedPoints, Matchup, placeDefenders } from '../engine/duel';
import { ArchetypeId, PlayerConfig } from '../types/basketball';
import { useSimStore } from './useSimStore';

/**
 * A two-player match on one device. The possession being planned lives in the sim store, so
 * the normal editor works on it; this store holds whose turn it is, the score, and what each
 * side planned last time.
 */
export type DuelPhase =
  | 'setup' // names and length
  | 'handoff_offense' // cover screen: pass the phone to the attacker
  | 'offense'
  | 'handoff_defense'
  | 'defense' // sees formation and types, never the play
  | 'playing'
  | 'result'
  | 'over';

type SimState = ReturnType<typeof useSimStore.getState>;
type OffensePlan = Pick<SimState, 'players' | 'steps' | 'ballHolderId' | 'activePresetId'>;
type DefensePlan = Pick<SimState, 'defenseScheme' | 'screenDefense' | 'defenseOrders'> & {
  players: PlayerConfig[];
};
type SavedPractice = OffensePlan &
  DefensePlan &
  Pick<SimState, 'court' | 'unit' | 'simMode' | 'activeStepIndex' | 'playbackSpeed'>;

export interface Side {
  name: string;
  score: number;
  /** Sum of what their attacks were worth on average */
  expected: number;
  offense?: OffensePlan;
  defense?: DefensePlan;
}

interface DuelStore {
  phase: DuelPhase | null;
  rounds: number;
  /** Possessions already played */
  played: number;
  sides: [Side, Side];
  /** Average points for the possession just played; null while it is being worked out */
  expected: number | null;
  seed: number;
  saved: SavedPractice | null;

  open: () => void;
  leave: () => void;
  start: (names: [string, string], rounds: number) => void;
  /** Moves on from a cover screen */
  reveal: () => void;
  loadPlay: (presetId: string) => void;
  setType: (playerId: string, type: ArchetypeId | undefined) => void;
  /** Returns false when the ball starts inside the arc */
  submitOffense: () => boolean;
  submitDefense: () => void;
  replay: () => void;
  finished: () => void;
  next: () => void;
}

const RUNS = 100;
const DEFAULT_TYPES: Partial<Record<string, ArchetypeId>> = {
  o1: 'playmaker',
  o2: 'sharpshooter',
  o3: 'slasher',
  o4: 'mid_scorer',
  o5: 'finisher',
  d1: 'ball_hawk',
  d2: 'lockdown',
  d5: 'rim_protector',
};

/** Both sides use the same squad: fixed bodies and skills by position, plus one of each type. */
const SQUAD = PLAY_PRESETS.find((p) => p.id === 'blank_sandbox')!.players;

export const attackerIndex = (played: number) => (played % 2) as 0 | 1;

function presetPlan(presetId: string, types: Partial<Record<string, ArchetypeId>>): OffensePlan {
  const preset = PLAY_PRESETS.find((p) => p.id === presetId)!;
  const players = preset.players.map((p) => {
    const base = SQUAD.find((s) => s.id === p.id)!;
    return {
      ...base,
      startPos: { ...p.startPos },
      offenseTask: p.offenseTask,
      defendTargetId: `o${p.id.slice(1)}`,
      archetype: types[p.id],
    };
  });
  return {
    players,
    steps: structuredClone(preset.steps),
    ballHolderId: preset.ballHolderId,
    activePresetId: preset.id,
  };
}

const sim = () => useSimStore.getState();

/** Loads a plan into the sim store with everything reset for this phase. */
function load(plan: Partial<SimState>, selectedPlayerId: string | null) {
  useSimStore.setState({
    ...plan,
    activeStepIndex: 0,
    selectedPlayerId,
    tool: 'select',
    panelOpen: false,
    match: true,
  });
  sim().resetSim(true);
}

const currentMatchup = (): Matchup => {
  const { players, steps, ballHolderId, court, defenseScheme, screenDefense, defenseOrders } = sim();
  return { players, steps, ballHolderId, court, defenseScheme, screenDefense, defenseOrders };
};

export const useDuelStore = create<DuelStore>((set, get) => {
  const updateSide = (index: number, patch: Partial<Side>) => {
    const sides = get().sides.map((s, i) => (i === index ? { ...s, ...patch } : s)) as [Side, Side];
    set({ sides });
  };

  return {
    phase: null,
    rounds: 3,
    played: 0,
    sides: [
      { name: '', score: 0, expected: 0 },
      { name: '', score: 0, expected: 0 },
    ],
    expected: null,
    seed: 1,
    saved: null,

    open: () => {
      const s = sim();
      s.pause();
      set({
        phase: 'setup',
        saved: {
          players: s.players,
          steps: s.steps,
          ballHolderId: s.ballHolderId,
          activePresetId: s.activePresetId,
          defenseScheme: s.defenseScheme,
          screenDefense: s.screenDefense,
          defenseOrders: s.defenseOrders,
          court: s.court,
          unit: s.unit,
          simMode: s.simMode,
          activeStepIndex: s.activeStepIndex,
          playbackSpeed: s.playbackSpeed,
        },
      });
    },

    leave: () => {
      const { saved } = get();
      if (saved) {
        load(saved, saved.ballHolderId);
        useSimStore.setState({ match: false, panelTab: 'player' });
        sim().selectStep(saved.activeStepIndex);
      }
      set({ phase: null, saved: null });
    },

    start: (names, rounds) => {
      useSimStore.setState({
        court: COURT_SPECS.FIBA,
        unit: 'm',
        simMode: 'script_then_react',
        playbackSpeed: 1,
      });
      set({
        phase: 'handoff_offense',
        rounds,
        played: 0,
        sides: [
          { name: names[0], score: 0, expected: 0 },
          { name: names[1], score: 0, expected: 0 },
        ],
      });
    },

    reveal: () => {
      const { phase, sides, played } = get();
      const attacker = attackerIndex(played);
      if (phase === 'handoff_offense') {
        // Start from last time's play, against a plain defense for trying things out
        const plan = sides[attacker].offense ?? presetPlan('blank_sandbox', DEFAULT_TYPES);
        load(
          {
            ...plan,
            players: placeDefenders(
              plan.players.map((p) => (p.team === 'defense' ? { ...p, archetype: undefined } : p)),
              sim().court
            ),
            defenseScheme: 'man_to_man',
            screenDefense: 'fight_over',
            defenseOrders: {},
            panelTab: 'player',
          },
          plan.ballHolderId
        );
        set({ phase: 'offense' });
      } else if (phase === 'handoff_defense') {
        const last = sides[1 - attacker].defense;
        const squad = sim().players.map((p) => {
          if (p.team === 'offense') return p;
          const before = last?.players.find((q) => q.id === p.id);
          return {
            ...p,
            defendTargetId: before?.defendTargetId ?? p.defendTargetId,
            archetype: before ? before.archetype : DEFAULT_TYPES[p.id],
          };
        });
        load(
          {
            players: placeDefenders(squad, sim().court),
            defenseScheme: last?.defenseScheme ?? 'man_to_man',
            screenDefense: last?.screenDefense ?? 'fight_over',
            defenseOrders: last?.defenseOrders ?? {},
            panelTab: 'defense',
          },
          null
        );
        set({ phase: 'defense' });
      }
    },

    loadPlay: (presetId) => {
      const types = Object.fromEntries(sim().players.map((p) => [p.id, p.archetype]));
      const plan = presetPlan(presetId, types);
      load({ ...plan, players: placeDefenders(plan.players, sim().court) }, plan.ballHolderId);
    },

    setType: (playerId, type) => {
      const { players, updatePlayer } = sim();
      const player = players.find((p) => p.id === playerId)!;
      // One of each type per side: taking a teammate's type swaps with them
      const other = type && players.find((p) => p.id !== playerId && p.archetype === type);
      if (other) updatePlayer(other.id, archetypePatch(other, player.archetype));
      updatePlayer(playerId, archetypePatch(player, type));
    },

    submitOffense: () => {
      if (!ballStartsOutside(sim())) return false;
      const { players, steps, ballHolderId, activePresetId } = sim();
      updateSide(attackerIndex(get().played), {
        offense: { players, steps, ballHolderId, activePresetId },
      });
      sim().resetSim(true);
      set({ phase: 'handoff_defense' });
      return true;
    },

    submitDefense: () => {
      const { players, defenseScheme, screenDefense, defenseOrders } = sim();
      updateSide(1 - attackerIndex(get().played), {
        defense: { players, defenseScheme, screenDefense, defenseOrders },
      });
      set({ phase: 'playing', seed: Math.floor(Math.random() * 1e9), expected: null });
      useSimStore.setState({ selectedPlayerId: null });
      sim().resetSim(true, get().seed);
      sim().play();
    },

    replay: () => {
      sim().resetSim(true, get().seed);
      sim().play();
    },

    finished: () => {
      if (get().phase !== 'playing') return;
      const { scoreResult } = sim().world;
      const { played, sides } = get();
      const attacker = attackerIndex(played);
      const points = scoreResult?.made ? scoreResult.points : 0;
      updateSide(attacker, { score: sides[attacker].score + points });
      set({ phase: 'result' });
      void expectedPoints(currentMatchup(), RUNS).then((expected) => {
        const now = get();
        if (now.phase !== 'result' || now.played !== played) return;
        updateSide(attacker, { expected: now.sides[attacker].expected + expected });
        set({ expected });
      });
    },

    next: () => {
      if (get().expected === null) return;
      sim().pause();
      const played = get().played + 1;
      set({ played, phase: played >= get().rounds * 2 ? 'over' : 'handoff_offense' });
    },
  };
});

// The possession ends inside the sim store; pick that up here
useSimStore.subscribe((s) => {
  if (s.world.phase === 'finished' && useDuelStore.getState().phase === 'playing') {
    useDuelStore.getState().finished();
  }
});
