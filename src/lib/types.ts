/* Shared record shapes. Both storage backends implement against these. */

export interface UserRecord {
  id: string;
  email: string;
  name: string;
  createdAt: number;
}

export interface TurnResult {
  turnId: string;
  npcEn: string;
  mode: 'reply' | 'repeat';
  transcript: string;
  score: number;
  missed: string[];
  keywordsHit: string[];
  tip: string;
}

export interface SessionRecord {
  id: string;
  scenarioId: string;
  scenarioTitle: string;
  level: string;
  startedAt: number;
  endedAt: number;
  durationMs: number;
  turns: TurnResult[];
  score: number;
  stars: number;
}

export interface ProgressRecord {
  scenarioId: string;
  bestStars: number;
  bestScore: number;
  tries: number;
  lastAt: number;
}

export interface PrefsRecord {
  rate: number;
  autoPlay: boolean;
  showZh: boolean;
}
