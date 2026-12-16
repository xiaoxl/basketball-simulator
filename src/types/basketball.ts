export type CourtStandardId = 'FIBA' | 'NBA' | 'NCAA' | 'NFHS' | 'FIBA_3X3' | 'CUSTOM';

export type UnitSystem = 'm' | 'ft';

export type TeamSide = 'offense' | 'defense';

export type PositionLabel = 'PG' | 'SG' | 'SF' | 'PF' | 'C';

export type InteractionTool = 'select' | 'draw_run' | 'draw_screen' | 'draw_pass';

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
  /** Optional delay in seconds before starting this step's action */
  delay?: number;
}

export interface PlayStep {
  id: string;
  name: string;
  note: string;
  actions: Record<string, StepPlayerAction>;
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
  /** Shooting skill 0..1 */
  shooting: number;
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
  decisionCooldown: number;
  aiTarget: Vec2 | null;
  openness: number;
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
  targetPlayerId?: string;
  progress: number;
  duration: number;
  shotWillMake?: boolean;
}

export interface SimEvent {
  time: number;
  text: string;
  type: 'info' | 'pass' | 'screen' | 'shot_make' | 'shot_miss' | 'mode';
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
