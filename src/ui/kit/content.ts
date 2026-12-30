// The lessons, experiments and incidents are plain JavaScript, because the command
// line and Claude Code read them too. These are their shapes, for the pages.

import { EXPERIMENTS as experiments, byId as experimentById, defaults as knobs } from '../../content/experiments.js';
import {
  INCIDENTS as incidents,
  incident as incidentById,
  PLACES as places,
  CAUSES as causes,
} from '../../content/incidents.js';
import * as path from '../../content/path.js';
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
export type Stage = {
  id: string;
  n: number;
  name: string;
  line: string;
  tools: string;
  can: string;
  parts: string[];
  lessons: Lesson[];
  tries: Record<string, string[]>;
  calls: string[];
  check: Question[];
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
  quiz: { q: string; options: string[]; answer: number; why: string };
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

export const EXPERIMENTS = experiments as unknown as Experiment[];
export const experiment = experimentById as unknown as (id: string) => Experiment | undefined;
export const knobsOf = knobs as unknown as (e: Experiment) => Record<string, unknown>;
export const INCIDENTS = incidents as unknown as Incident[];
export const incident = incidentById as unknown as (id: string) => Incident | undefined;
export const PLACES = places as unknown as [string, string][];
export const CAUSES = causes as unknown as [string, string][];

export const STAGES = path.STAGES as unknown as Stage[];
export const LESSONS = path.LESSONS as unknown as Lesson[];
export const ROUTE = path.ROUTE as unknown as Stop[];
export const OLD = path.OLD as Record<string, string>;
export const lesson = path.lesson as unknown as (id: string) => Lesson | undefined;
export const stage = path.stage as unknown as (id: string) => Stage | undefined;
export const stageOf = path.stageOf as unknown as (id: string) => Stage | undefined;
export const needs = path.needs as unknown as (id: string) => Lesson[];
export const after = path.after as unknown as (hash: string) => Stop | undefined;
export const question = path.question as unknown as (
  id: string,
  step: number,
) =>
  { q: string; options: string[]; answer: number; why: (k: number) => string; title: string; hash: string } | undefined;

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
