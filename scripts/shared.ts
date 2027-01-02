import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface Alt { san: string; reply: string; eval: number }
export interface Shape { from: string; to?: string; color?: 'green' | 'red' | 'blue' | 'yellow' }
export interface PlanBoard { ply: number; shapes: Shape[] }
export interface MoveStats { total: number; n: number; w: number; d: number; b: number; alts?: { san: string; n: number }[] }
export interface Mistake { san: string; line: string[]; text: string; eval?: number }
export interface Versus { line: string; text: string }
export interface Move { san: string; note: string; deep?: string; eval?: number; why?: Record<string, string>; mistakes?: Mistake[]; versus?: Versus[]; caps?: Alt[]; stats?: MoveStats; shapes?: Shape[]; narration?: string }
export interface PlanStep { text: string; shapes: Shape[] }
export interface Variation { id: string; name: string; strategy: string; board?: PlanBoard; plan?: { steps: PlanStep[] }; narration?: string; moves: Move[] }
export interface Opening {
  id: string; name: string; color: 'white' | 'black'; summary: string;
  status: 'draft' | 'reviewed';
  goal: { title: string; text: string; plans: string[]; narration?: string; board?: PlanBoard & { variation: string } };
  variations: Variation[];
}

export const CONTENT_DIR = join(import.meta.dirname, '..', 'content');

export function listContentFiles(): string[] {
  return readdirSync(CONTENT_DIR).filter(f => f.endsWith('.json')).map(f => join(CONTENT_DIR, f));
}
export function loadOpening(file: string): Opening {
  return JSON.parse(readFileSync(file, 'utf8')) as Opening;
}
