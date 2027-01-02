// The lessons, experiments and incidents are plain JavaScript, because the command
// line and Claude Code read them too. These are their shapes, for the pages, and their names.
// What is in them comes with the page that shows it: see course.ts.

import { NAMES } from 'virtual:names';
import * as roads from '../../content/route.js';
import * as map from '../../content/map.js';
import { WORDS as words, SPELLINGS as spellings } from '../../content/words.js';
import { PARTS as parts } from '../../content/parts.js';

// biome-ignore lint/suspicious/noExplicitAny: the world of the simulation is large and lives in the engine
export type World = any;
export type Acts = Record<string, unknown> | Record<string, unknown>[];
export type Frame = {
  good: number;
  page: boolean;
  alerts: unknown[];
  queue: { age: number };
} & Record<string, unknown>;

export type Question = { q: string; of: [string, string][]; a: number };
export type State = Record<string, any>;
export type View = { boxes: State[]; go?: unknown[]; say?: string; count?: boolean };
export type Act = [string | ((s: State) => string), (s: State) => State, ((s: State) => State)?] | Slide;
export type Slide = {
  slide: string;
  label: string;
  min: number;
  max: number;
  step?: number;
  say?: (v: number) => string;
};
type Drawn = {
  at?: Record<string, [number, number]>;
  tall?: Record<string, [number, number]>;
  wires?: string[];
  groups?: State[];
  min?: number;
  cols?: number;
};
export type Toy = Drawn & { title: string; state: State; acts: Act[]; show: (s: State) => View; steps?: undefined };
export type Walk = Drawn & {
  title: string;
  nodes: Record<string, State>;
  steps: {
    say: string;
    go?: unknown[];
    set?: Record<string, State>;
    hot?: string[];
    ask?: { q: string; of: string[]; a: number; why: string };
  }[];
};
export type Figure = Toy | Walk;
export type Knob = { label?: string; of: (string | number)[]; v?: string | number };
export type Bench = Drawn & {
  title: string;
  lead: string;
  file: string;
  rungs: { name: string; text: string; why: string; with?: State }[];
  notes?: [string, string][];
  knobs?: Record<string, Knob>;
  state?: State;
  acts?: Act[];
  show?: (s: State) => View;
  goals?: [string, (s: State) => boolean][];
  goalsTitle?: string;
  touched?: (s: State) => State;
};
export type Spot = { q: string; file: string; text: string; line: number; why: string; hint: string };
export type Hands = {
  title: string;
  intro: string;
  together?: boolean;
  scn?: State;
  warm?: number;
  focus?: string[];
  tasks: { say: string; cmd: string; ok: RegExp; then: string }[];
  end?: string;
};
export type Lesson = {
  id: string;
  name: string;
  title: string;
  problem: string;
  /** The whole lesson in a sentence or two, for its end. */
  short: string;
  is: string[];
  like?: string;
  words: string[];
  fig?: Figure;
  inside?: Figure;
  bench?: Bench | Bench[];
  spot?: Spot;
  hands?: Hands;
  mix?: [string, string][];
  check: Question[];
  explain?: { q: string; points: string[]; model: string };
  own?: { needs: string; cmds: [string, string][] };
  more?: [string, string];
};
/** What the lists know about a lesson, an experiment and an incident. */
export type Named = { id: string; name: string; title: string };
export type Try = { id: string; title: string; type: Experiment['predict']['type'] };
export type Call = Pick<Incident, 'id' | 'level' | 'title' | 'minutes' | 'brief'>;
export type Stage = {
  id: string;
  n: number;
  name: string;
  line: string;
  tools: string;
  can: string;
  parts: string[];
  lessons: Named[];
  tries: Record<string, string[]>;
  calls: string[];
  /** One entry for each question of the check. */
  check: unknown[];
  page?: [string, string];
  real?: [string, string][];
};
export type Stop = { kind: 'lesson' | 'check' | 'try' | 'call'; id: string; hash: string; stage: Stage };

type Lines = {
  keys: [string, string][];
  unit: string;
  max?: number;
  min?: number;
  label?: string;
  marks?: [number, string][];
};
export type Experiment = {
  id: string;
  title: string;
  secs: number;
  focus: string[];
  ask: string;
  scene: string;
  predict: {
    type: 'draw' | 'choice' | 'number';
    key: string;
    known: number;
    max: number;
    min: number;
    start: number;
    log?: boolean;
    unit: string;
    label?: string;
    options: string[];
  };
  knobs?: Record<string, { label: string; of: unknown[]; say: (v: unknown) => string }>;
  chart: Lines;
  under?: Lines;
  versus?: { label: string; key?: string }[];
  tell: (run: World) => string;
  why: string[];
  real: [string, string][];
  quiz: Question;
  more?: [string, string];
};
export type Incident = {
  id: string;
  level: number;
  title: string;
  minutes: number;
  brief: string;
  page: string;
  scn: State;
  where: string[];
  cause: string[];
  hints: string[];
  what: string;
  tell: string;
  lesson: string;
  fix: [unknown, string][];
  also?: { say: string }[];
  wrong: { say: string }[];
  prevent: string[];
  next: string[];
  more?: [string, string];
  calm?: boolean;
  over?: string;
  metric?: [string, string, string];
};
type Part = {
  name: string;
  the?: string;
  at: [number, number];
  tall: [number, number];
  out?: boolean;
  is: string;
  lessons: string[];
};
export type Link = [string, string, string, string];

const { stages, experiments, incidents } = NAMES as unknown as {
  stages: Stage[];
  experiments: Try[];
  incidents: Call[];
};
const by = <T extends { id: string }>(xs: T[]) => {
  const all = new Map(xs.map((x) => [x.id, x]));
  return (id: string) => all.get(id);
};
export const EXPERIMENTS = experiments;
export const experiment = by(experiments);
export const INCIDENTS = incidents;
export const incident = by(incidents);

const road = roads.route(stages) as unknown as {
  LESSONS: Named[];
  ROUTE: Stop[];
  needs: (id: string) => Named[];
  after: (hash: string) => Stop | undefined;
};
export const STAGES = stages;
export const LESSONS = road.LESSONS;
export const ROUTE = road.ROUTE;
export const OLD = roads.OLD as Record<string, string>;
export const lesson = by(LESSONS);
export const stage = by(stages);
export const stageOf = (id: string) => ROUTE.find((x) => x.id === id && x.kind !== 'check')?.stage;
export const { needs, after } = road;

export const MAP = map.PARTS as unknown as Record<string, Part>;
export const LINKS = map.LINKS as unknown as Link[];
export const WIRES = map.WIRES as string[];
export const JOURNEYS = map.JOURNEYS as unknown as {
  id: string;
  name: string;
  line: string;
  steps: [string, string][];
  end: string;
}[];
export const wire = map.wire as unknown as (l: Link) => string;
export const around = map.around as unknown as (ids: string[]) => Link[];
export const partsOf = map.partsOf as (lesson: string) => string[];

export const WORDS = words as unknown as Record<string, [string, string, string, string[]?]>;
export const SPELLINGS = spellings as unknown as [string, string][];
export const PARTS = parts as unknown as Record<
  string,
  { name: string; is: string; leans: string; fails: string[]; look: string[] }
>;
