// Everything that is in the lessons, experiments and incidents. It is large, so only the pages
// that show it bring it along. Lists and links use the names in content.ts.

import { EXPERIMENTS as experiments, byId, defaults } from '../../content/experiments.js';
import { CAUSES as causes, incident as incidentById, PLACES as places } from '../../content/incidents.js';
import * as path from '../../content/path.js';
import type { Experiment, Incident, Lesson, Question } from './content';

export const EXPERIMENTS = experiments as unknown as Experiment[];
export const experiment = byId as unknown as (id: string) => Experiment | undefined;
export const knobsOf = defaults as unknown as (e: Experiment) => Record<string, unknown>;
export const incident = incidentById as unknown as (id: string) => Incident | undefined;
export const PLACES = places as unknown as [string, string][];
export const CAUSES = causes as unknown as [string, string][];
export const LESSONS = path.LESSONS as unknown as Lesson[];
export const lesson = path.lesson as unknown as (id: string) => Lesson | undefined;
export const checkOf = (stage: string) => (path.stage(stage)?.check ?? []) as unknown as Question[];
export const question = path.question as unknown as (
  id: string,
  step: number,
) =>
  { q: string; options: string[]; answer: number; why: (k: number) => string; title: string; hash: string } | undefined;
