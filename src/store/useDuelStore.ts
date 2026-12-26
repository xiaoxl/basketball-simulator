import { create } from 'zustand';
import { archetypePatch } from '../data/archetypes';
import { COURT_SPECS } from '../data/courtSpecs';
import { PLAY_PRESETS } from '../data/playPresets';
import { ballStartsOutside, expectedPoints, Matchup, placeDefenders } from '../engine/duel';
import {
  decodeLink,
  encodeLink,
  packDefense,
  PackedDefense,
  PackedOffense,
  packOffense,
  PastPossession,
  SQUAD,
  unpackMatchup,
  unpackOffense,
} from '../engine/duelLink';
import { ArchetypeId, PlayerConfig } from '../types/basketball';
import { useSimStore } from './useSimStore';

/**
 * A two-player match, on one device or by sending links back and forth. The possession being planned lives in the sim store, so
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
  // By link only:
  | 'share' // the attack is ready to send
  | 'invite' // just opened a link
  | 'reviewing' // watching how the other side defended your last attack
  | 'review'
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

/** Kept on this device, so a closed page can pick up again and a possession counts once. */
interface MatchRecord {
  phase: 'offense' | 'share' | 'playing' | 'over';
  link: LinkMatch;
  rounds: number;
  played: number;
  sides: [Side, Side];
}

interface LinkMatch {
  id: string;
  /** Which side this device plays */
  me: 0 | 1;
  /** Decided when the attack is locked, so reopening a link cannot change the luck */
  seed: number;
  attack: PackedOffense | null;
  defense: PackedDefense | null;
  last: PastPossession | null;
}

interface DuelStore {
  phase: DuelPhase | null;
  rounds: number;
  /** Possessions already played */
  played: number;
  sides: [Side, Side];
  /** Average points for the possession just played; null while it is being worked out */
  expected: number | null;
  /** Points on the possession just played */
  points: number;
  seed: number;
  saved: SavedPractice | null;
  link: LinkMatch | null;
  /** The link to send, in the share and final phases */
  url: string;
  badLink: boolean;

  open: () => void;
  leave: () => void;
  start: (names: [string, string], rounds: number) => void;
  /** Starts a match by link; the other side fills in their own name */
  startByLink: (name: string, rounds: number) => void;
  /** Opens a link's code; also picks up a match already under way on this device */
  openLink: (code: string) => void;
  /** Goes on from an opened link; the name is only used the first time */
  accept: (name: string) => void;
  resumeLast: () => void;
  dismissBadLink: () => void;
  /** Moves on from a cover screen */
  reveal: () => void;
  loadPlay: (presetId: string) => void;
  setType: (playerId: string, type: ArchetypeId | undefined) => void;
  /** Returns false when the ball starts inside the arc */
  submitOffense: () => boolean;
  submitDefense: () => void;
  replay: () => void;
  saveDraft: () => void;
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

const PREFIX = 'courtcraft-match-';
const LAST = 'courtcraft-last-match';
const KEEP = 10;

function saveRecord(record: MatchRecord) {
  try {
    const key = PREFIX + record.link.id;
    const recent = [key, ...recentKeys().filter((k) => k !== key)];
    localStorage.setItem(key, JSON.stringify(record));
    recent.slice(KEEP).forEach((k) => localStorage.removeItem(k));
    localStorage.setItem(LAST, JSON.stringify(recent.slice(0, KEEP)));
  } catch {
    // Without storage the match still works, but not across reloads
  }
}

function recentKeys(): string[] {
  try {
    const keys = JSON.parse(localStorage.getItem(LAST) ?? '[]');
    return Array.isArray(keys) ? keys : [];
  } catch {
    return [];
  }
}

function readRecord(key: string | undefined): MatchRecord | null {
  try {
    return JSON.parse(localStorage.getItem(key ?? '') ?? 'null');
  } catch {
    return null;
  }
}

/** The latest match by link that is still going on this device. */
export function unfinishedMatch(): MatchRecord | null {
  const record = readRecord(recentKeys()[0]);
  return record && record.phase !== 'over' ? record : null;
}

const LINK_MARK = '#m=';
/** The match code in the page's address, if there is one. */
export const linkCode = () =>
  typeof location !== 'undefined' && location.hash.startsWith(LINK_MARK)
    ? location.hash.slice(LINK_MARK.length)
    : null;

/** Keeps the address in step, so reloading the page returns to the match. */
function setAddress(url: string) {
  if (typeof history !== 'undefined') history.replaceState(null, '', url);
}
const pageUrl = () =>
  typeof location === 'undefined' ? '' : location.origin + location.pathname + location.search;

const newSeed = () => Math.floor(Math.random() * 0xffffffff);

/** Which possession is on screen: a review looks back at the one before. */
export const shownPossession = (s: Pick<DuelStore, 'phase' | 'played'>) =>
  s.phase === 'reviewing' || s.phase === 'review' || s.phase === 'invite' ? s.played - 1 : s.played;

export const useDuelStore = create<DuelStore>((set, get) => {
  const updateSide = (index: number, patch: Partial<Side>) => {
    const sides = get().sides.map((s, i) => (i === index ? { ...s, ...patch } : s)) as [Side, Side];
    set({ sides });
  };

  const startOffense = () => {
    const { sides, played } = get();
    const attacker = attackerIndex(played);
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
  };

  const startDefense = () => {
    const { sides, played, link } = get();
    const attacker = attackerIndex(played);
    if (link?.attack) load(unpackOffense(link.attack), null);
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
  };

  /** Runs a possession from its packed plans, exactly as the other device does. */
  const playPacked = (offense: PackedOffense, defense: PackedDefense, seed: number) => {
    load(unpackMatchup(offense, defense, sim().court), null);
    sim().resetSim(true, seed);
    sim().play();
  };

  const linkUrl = () => {
    const { link, rounds, played, sides } = get();
    if (!link) return '';
    const { id, last, attack, seed } = link;
    const lang = sim().language;
    return `${pageUrl()}#m=${encodeLink({ id, lang, rounds, played, sides, last, attack, seed })}`;
  };

  const save = (phase: MatchRecord['phase']) => {
    const { link, rounds, played, sides } = get();
    if (link) saveRecord({ phase, link, rounds, played, sides });
  };

  /** Puts practice aside and applies match settings. */
  const enter = () => {
    const s = sim();
    s.pause();
    if (!get().saved) {
      set({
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
    }
  };
  const matchSettings = () =>
    useSimStore.setState({
      court: COURT_SPECS.FIBA,
      unit: 'm',
      simMode: 'script_then_react',
      playbackSpeed: 1,
    });

  const showShare = (phase: 'share' | 'over') => {
    const url = linkUrl();
    if (url) setAddress(url);
    set({ phase, url });
  };

  const resume = (record: MatchRecord) => {
    enter();
    matchSettings();
    const { phase, link, rounds, played, sides } = record;
    set({ link, rounds, played, sides, expected: null, url: '' });
    if (phase === 'offense') startOffense();
    else if (phase === 'playing' && link.attack && link.defense) {
      set({ phase: 'playing', seed: link.seed });
      playPacked(link.attack, link.defense, link.seed);
    } else showShare(phase === 'over' ? 'over' : 'share');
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
    points: 0,
    seed: 1,
    saved: null,
    link: null,
    url: '',
    badLink: false,

    open: () => {
      enter();
      set({ phase: 'setup', link: null });
    },

    leave: () => {
      const { saved, link, phase } = get();
      if (phase === 'offense') get().saveDraft();
      if (link || linkCode()) setAddress(pageUrl());
      if (saved) {
        load(saved, saved.ballHolderId);
        useSimStore.setState({ match: false, panelTab: 'player' });
        sim().selectStep(saved.activeStepIndex);
      }
      set({ phase: null, saved: null, link: null, url: '' });
    },

    start: (names, rounds) => {
      matchSettings();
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

    startByLink: (name, rounds) => {
      matchSettings();
      const id = Array.from({ length: 10 }, () => Math.floor(Math.random() * 36).toString(36)).join('');
      set({
        rounds,
        played: 0,
        sides: [
          { name, score: 0, expected: 0 },
          { name: '', score: 0, expected: 0 },
        ],
        link: { id, me: 0, seed: 0, attack: null, defense: null, last: null },
      });
      startOffense();
      save('offense');
    },

    openLink: (code) => {
      const incoming = decodeLink(code);
      if (!incoming) {
        if (get().phase === null) setAddress(pageUrl());
        set({ badLink: true });
        return;
      }
      const { id, rounds, played, last, attack, seed } = incoming;
      const known = readRecord(PREFIX + id);
      // Already sent, played or moved past this one here: go on from there
      if (known && known.played >= played) {
        resume(known);
        return;
      }
      enter();
      matchSettings();
      let saidLanguage = true;
      try {
        saidLanguage = !!localStorage.getItem('courtcraft-lang');
      } catch {
        // ignore
      }
      if (!saidLanguage) sim().setLanguage(incoming.lang);
      const me = (1 - attackerIndex(played)) as 0 | 1;
      const sides = incoming.sides.map((side, i) =>
        // Remember what you planned last time
        i === me && known ? { ...side, offense: known.sides[i].offense, defense: known.sides[i].defense } : side
      ) as [Side, Side];
      set({
        phase: 'invite',
        rounds,
        played,
        sides,
        expected: null,
        url: '',
        link: { id, me, seed, attack, defense: null, last },
      });
    },

    accept: (name) => {
      const { link, sides } = get();
      if (!link) return;
      if (!sides[link.me].name) updateSide(link.me, { name });
      if (link.last) {
        const { offense, defense, seed, expected } = link.last;
        set({ phase: 'reviewing', seed, expected });
        playPacked(offense, defense, seed);
      } else startDefense();
    },

    resumeLast: () => {
      const record = unfinishedMatch();
      if (record) resume(record);
    },

    dismissBadLink: () => set({ badLink: false }),

    reveal: () => {
      const { phase } = get();
      if (phase === 'handoff_offense') startOffense();
      else if (phase === 'handoff_defense') startDefense();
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
      const { link } = get();
      if (link) {
        const attack = packOffense({ players, steps, ballHolderId, activePresetId });
        set({ link: { ...link, attack, defense: null, seed: newSeed() } });
        save('share');
        showShare('share');
      } else set({ phase: 'handoff_defense' });
      return true;
    },

    submitDefense: () => {
      const { players, defenseScheme, screenDefense, defenseOrders } = sim();
      updateSide(1 - attackerIndex(get().played), {
        defense: { players, defenseScheme, screenDefense, defenseOrders },
      });
      const { link } = get();
      if (link?.attack) {
        const defense = packDefense(sim());
        set({ phase: 'playing', seed: link.seed, expected: null, link: { ...link, defense } });
        save('playing');
        playPacked(link.attack, defense, link.seed);
        return;
      }
      set({ phase: 'playing', seed: newSeed(), expected: null });
      useSimStore.setState({ selectedPlayerId: null });
      sim().resetSim(true, get().seed);
      sim().play();
    },

    saveDraft: () => {
      const { link, phase, played } = get();
      if (!link || phase !== 'offense') return;
      const { players, steps, ballHolderId, activePresetId } = sim();
      updateSide(attackerIndex(played), { offense: { players, steps, ballHolderId, activePresetId } });
      save('offense');
    },

    replay: () => {
      sim().resetSim(true, get().seed);
      sim().play();
    },

    finished: () => {
      if (get().phase === 'reviewing') set({ phase: 'review' });
      if (get().phase !== 'playing') return;
      const { scoreResult } = sim().world;
      const { played, sides, seed } = get();
      const attacker = attackerIndex(played);
      const points = scoreResult?.made ? scoreResult.points : 0;
      updateSide(attacker, { score: sides[attacker].score + points });
      set({ phase: 'result', points });
      void expectedPoints(currentMatchup(), RUNS).then((expected) => {
        const now = get();
        if (now.phase !== 'result' || now.played !== played || now.seed !== seed) return;
        updateSide(attacker, { expected: now.sides[attacker].expected + expected });
        set({ expected });
      });
    },

    next: () => {
      const { phase, expected, link, sides, rounds, seed } = get();
      if (expected === null) return;
      sim().pause();
      const over = (played: number) => played >= rounds * 2;
      if (phase === 'reviewing' || phase === 'review') {
        if (over(get().played)) {
          save('over');
          showShare('over');
        } else startDefense();
        return;
      }
      const played = get().played + 1;
      if (!link) {
        set({ played, phase: over(played) ? 'over' : 'handoff_offense' });
        return;
      }
      if (!link.attack || !link.defense) return;
      // The other side has not seen this possession yet: it travels with the next link
      const last = {
        offense: link.attack,
        defense: link.defense,
        seed,
        points: get().points,
        expected,
      };
      set({ played, sides, link: { ...link, last, attack: null, defense: null } });
      if (over(played)) {
        save('over');
        showShare('over');
      } else {
        startOffense();
        save('offense');
      }
    },
  };
});

// The possession ends inside the sim store; pick that up here
let draftTimer: ReturnType<typeof setTimeout> | undefined;
useSimStore.subscribe((s, before) => {
  // A play being drawn survives the page closing
  const duel = useDuelStore.getState();
  if (duel.link && duel.phase === 'offense' && (s.steps !== before.steps || s.players !== before.players || s.ballHolderId !== before.ballHolderId)) {
    clearTimeout(draftTimer);
    draftTimer = setTimeout(() => useDuelStore.getState().saveDraft(), 300);
  }
  if (s.world.phase === 'finished' && ['playing', 'reviewing'].includes(duel.phase ?? '')) {
    useDuelStore.getState().finished();
  }
});
