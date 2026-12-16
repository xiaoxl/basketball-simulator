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
  /** Full court width in meters */
  width: number;
  /** Half-court length from baseline to midcourt line in meters */
  halfLength: number;
  /** Distance from baseline to hoop center in meters */
  hoopFromBaseline: number;
  /** Backboard distance from baseline in meters */
  backboardFromBaseline: number;
  /** Backboard width in meters */
  backboardWidth: number;
  /** Paint (key) width in meters */
  paintWidth: number;
  /** Paint (key) length from baseline to free throw line in meters */
  paintLength: number;
  /** Free throw circle radius in meters */
  freeThrowRadius: number;
  /** Restricted area arc radius in meters */
  restrictedRadius: number;
  /** 3-point arc radius from hoop center in meters */
  threePointRadius: number;
  /** Distance from hoop center (horizontally) to corner 3pt straight line in meters; null if pure arc */
  threePointCornerX: number | null;
  /** Center circle radius in meters */
  centerCircleRadius: number;
}

export interface RouteSegment {
  type: 'run' | 'screen' | 'pass';
  points: Vec2[];
  /** Optional target player ID for passes or screens */
  targetPlayerId?: string;
}

export interface PlayerConfig {
  id: string;
  number: number;
  position: PositionLabel;
  team: TeamSide;
  /** Initial position on the half-court in meters */
  startPos: Vec2;
  /** Assigned offensive task (used for offense) */
  offenseTask: OffenseTask;
  /** Specific matchup ID for man-to-man defense */
  defendTargetId?: string;
  /** Drawn route path in meters (executed first in simulation) */
  route: Vec2[];
  /** Optional screen point at end of route */
  endsWithScreen?: boolean;
  /** Optional scripted pass target after completing route or at a trigger */
  scriptedPassToId?: string;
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
  facing: number; // radians
  hasBall: boolean;
  offenseTask: OffenseTask;
  defendTargetId?: string;
  /** Progress along scripted route */
  routeIndex: number;
  /** Whether player has finished scripted route and entered Read & React mode */
  inReadReact: boolean;
  /** Current action label for HUD/badges */
  actionLabel: string;
  /** Whether currently setting a screen */
  isScreening: boolean;
  /** Cooldown before next autonomous decision */
  decisionCooldown: number;
  /** Current autonomous target position in Read & React */
  aiTarget: Vec2 | null;
  /** Openness score 0 (smothered) to 1 (wide open) */
  openness: number;
  /** Recent trail for visual feedback */
  trail: Vec2[];
}

export interface BallState {
  pos: Vec2;
  /** Height above court in meters (for shot/pass arc visualization) */
  z: number;
  holderId: string | null;
  inFlight: boolean;
  flightType: 'none' | 'pass' | 'shot';
  fromPos: Vec2;
  toPos: Vec2;
  targetPlayerId?: string;
  progress: number; // 0..1
  duration: number; // seconds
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
  players: PlayerRuntime[];
  ball: BallState;
  events: SimEvent[];
  scoreResult: null | { made: boolean; points: 2 | 3; shooter: string };
}

export interface PlayPreset {
  id: string;
  name: string;
  category: 'Pick & Roll' | 'Motion' | 'Set Play' | 'Zone Offense' | 'Sandbox';
  description: string;
  teachingSteps: string[];
  recommendedCourt?: CourtStandardId;
  defenseScheme: DefenseScheme;
  screenDefense: ScreenDefense;
  ballHolderId: string;
  players: PlayerConfig[];
}
