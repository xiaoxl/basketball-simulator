export type CourtStandardId = 'FIBA' | 'NBA' | 'NCAA' | 'NFHS' | 'FIBA_3X3' | 'CUSTOM';

export type UnitSystem = 'm' | 'ft';

export type TeamSide = 'offense' | 'defense';

export type PositionLabel = 'PG' | 'SG' | 'SF' | 'PF' | 'C';

export type InteractionTool = 'select' | 'draw_run' | 'draw_screen' | 'draw_pass' | 'draw_shot';

export type OffenseTask =
  | 'ball_handler'
  | 'screener_roll'
  | 'screener_pop'
  | 'spot_up'
  | 'cutter'
  | 'post_up'
  | 'freestyle';

export type DefenseScheme = 'man_to_man' | 'zone_2_3' | 'zone_3_2' | 'box_and_1';

export type ScreenDefense = 'fight_over' | 'go_under' | 'switch' | 'drop' | 'hedge';

export type SimMode = 'script_then_react' | 'teaching_script';

export interface Vec2 {
  /** Horizontal position in meters, 0 = court center, negative = left, positive = right */
  x: number;
  /** Depth from baseline in meters, 0 = baseline, positive = toward half-court */
  y: number;
}

export interface CourtSpec {
  id: CourtStandardId;
  name: string;
  shortName: string;
  description: string;
  width: number;
  halfLength: number;
  hoopFromBaseline: number;
  backboardFromBaseline: number;
  backboardWidth: number;
  paintWidth: number;
  paintLength: number;
  freeThrowRadius: number;
  restrictedRadius: number;
  threePointRadius: number;
  threePointCornerX: number | null;
  centerCircleRadius: number;
}

export interface StepPlayerAction {
  /** Drawn path for this player during this step */
  route: Vec2[];
  /** Whether the route ends in a screen (T-bar) */
  endsWithScreen?: boolean;
  /** Optional teammate ID to pass to during this step */
  passToId?: string;
  /** Shoots once they have the ball and have finished their route. Ends the possession. */
  shoot?: boolean;
  /** Optional delay in seconds before starting this step's action */
  delay?: number;
}

export interface PlayStep {
  id: string;
  name: string;
  note: string;
  actions: Record<string, StepPlayerAction>;
}

/** Ready-made player types; see `ARCHETYPES` */
export type ArchetypeId =
  | 'sharpshooter'
  | 'slasher'
  | 'playmaker'
  | 'mid_scorer'
  | 'finisher'
  | 'lockdown'
  | 'ball_hawk'
  | 'rim_protector';

/** Abilities and habits that shape decisions and outcomes in Read & React, each 0..1 */
export interface PlayerTraits {
  /** Three-point shooting */
  three: number;
  /** Mid-range shooting */
  mid: number;
  /** Scoring at the rim */
  finishing: number;
  /** Pass accuracy and how fast the player reads the floor */
  passing: number;
  /** Beating a defender and protecting the ball */
  handling: number;
  /** Holding ground and pushing through contact, together with body weight */
  strength: number;
  /** Staying in front and contesting shots */
  defense: number;
  /** Place in the pecking order: how much teammates look to get this player the ball */
  shotPriority: number;
  /** With the ball: 0 = pass first, 1 = shoot first */
  shotTendency: number;
  /** 0 = stays outside, 1 = attacks the rim at every chance */
  driveTendency: number;
  /** On the ball: 0 = lays off to stop the drive, 1 = right up on the shooter */
  pressure: number;
  /** 0 = stays with their own player, 1 = leaves early to help at the rim */
  help: number;
  /** 0 = plays it safe, 1 = jumps passing lanes and reaches, and gets beaten when it fails */
  gamble: number;
}

export interface PlayerConfig {
  id: string;
  number: number;
  position: PositionLabel;
  team: TeamSide;
  /** Starting position at Step 1 in meters */
  startPos: Vec2;
  /** Offensive role/task used in Read & React after scripted steps */
  offenseTask: OffenseTask;
  /** Man-to-man matchup target ID */
  defendTargetId?: string;
  /** Player movement speed in m/s */
  speed: number;
  /** Body weight in kg; defaults to a typical one for the position */
  weight?: number;
  /** General jump-shot skill 0..1: the default for the `three` and `mid` traits */
  shooting: number;
  /** Player type, which sets the traits it is known for */
  archetype?: ArchetypeId;
  /** Individual tweaks; any left out come from the type, then from the position */
  traits?: Partial<PlayerTraits>;
}

export interface PlayerRuntime {
  id: string;
  number: number;
  position: PositionLabel;
  team: TeamSide;
  pos: Vec2;
  vel: Vec2;
  facing: number;
  hasBall: boolean;
  offenseTask: OffenseTask;
  defendTargetId?: string;
  /** Current waypoint index inside active step's route */
  routeIndex: number;
  /** Closest they have come to the next route point, and time since that improved */
  routeLeft: number;
  stuckFor: number;
  /** Whether player finished their route in the current step */
  stepRouteDone: boolean;
  /** Whether player already sent their scripted pass in the current step */
  stepPassSent: boolean;
  /** Remaining seconds to hold screen posture */
  screenHoldLeft: number;
  /** Whether player has finished all scripted steps and entered Read & React */
  inReadReact: boolean;
  actionLabel: string;
  isScreening: boolean;
  /** Whether the defense already switched on this player's current screen */
  screenSwitched: boolean;
  /** Read & React: seconds before this player may set another ball screen */
  screenCooldown: number;
  /** Read & React: current off-ball intention */
  aiMode: 'space' | 'to_screen' | 'screening' | 'roll';
  /** Read & React: seconds the player has held the ball */
  holdTime: number;
  /** Teammate who last passed to this player */
  lastPasserId?: string;
  /** Read & React: seconds a defender stays off balance after being beaten */
  beatenLeft: number;
  /** Defender hedging an off-ball screen: who they step out on, and for how much longer */
  showId?: string;
  showLeft: number;
  decisionCooldown: number;
  aiTarget: Vec2 | null;
  openness: number;
  /** How open they were when they started their shooting motion on a scripted shot */
  gatherOpenness: number;
  trail: Vec2[];
}

export interface BallState {
  pos: Vec2;
  z: number;
  holderId: string | null;
  inFlight: boolean;
  flightType: 'none' | 'pass' | 'shot';
  fromPos: Vec2;
  toPos: Vec2;
  /** Passer or shooter */
  fromPlayerId?: string;
  targetPlayerId?: string;
  /** Defender who will pick off this pass */
  interceptedById?: string;
  progress: number;
  duration: number;
  shotWillMake?: boolean;
}

export interface SimEvent {
  time: number;
  /** What happened; `eventText` turns it into a sentence in the user's language */
  key:
    | 'ready'
    | 'step'
    | 'freestyle'
    | 'walkthrough_done'
    | 'pass'
    | 'pass_skipped'
    | 'shot_skipped'
    | 'route_blocked'
    | 'screen'
    | 'switch'
    | 'shot'
    | 'made'
    | 'missed'
    | 'steal'
    | 'shot_clock';
  who?: PositionLabel;
  to?: PositionLabel;
  /** 1-based step number */
  step?: number;
  points?: 2 | 3;
  percent?: number;
  type: 'info' | 'pass' | 'screen' | 'shot_make' | 'shot_miss' | 'turnover' | 'mode';
}

/** Special instructions for the defense, each naming one offensive player */
export interface DefenseOrders {
  /** A second defender attacks this player whenever they have the ball */
  doubleId?: string;
  /** Their defender stands in the passing lane, giving up the cut behind (man-to-man) */
  denyId?: string;
  /** Their defender drops off to guard the paint (man-to-man) */
  leaveId?: string;
}

export interface SimWorld {
  time: number;
  phase: 'setup' | 'scripted' | 'read_react' | 'finished';
  currentStepIndex: number;
  stepElapsed: number;
  players: PlayerRuntime[];
  ball: BallState;
  events: SimEvent[];
  scoreResult: null | { made: boolean; points: 2 | 3; shooter: string };
  turnover: null | { kind: 'steal' | 'shot_clock'; by?: PositionLabel };
  /** Seconds left to shoot */
  shotClock: number;
  orders: DefenseOrders;
  /** Random source; pass a seeded one for repeatable runs */
  rng: () => number;
}

export interface PlayPreset {
  id: string;
  name: string;
  category: 'Multi-Step Chain' | 'Pick & Roll' | 'Motion' | 'Set Play' | 'Zone Offense' | 'Sandbox';
  description: string;
  recommendedCourt?: CourtStandardId;
  defenseScheme: DefenseScheme;
  screenDefense: ScreenDefense;
  ballHolderId: string;
  players: PlayerConfig[];
  steps: PlayStep[];
}
