/* 把场景 + 对话历史喂给模型，一次拿到「对方怎么接」和「你这句的反馈」。 */

import { chatJson } from './ai';
import type { Scenario } from '../data/scenarios';

export interface AiFix {
  from: string;
  to: string;
  why: string;
}

export interface AiTurn {
  reply: string;
  replyZh: string;
  score: number;
  summary: string;
  better: string;
  fixes: AiFix[];
  tip: string;
}

const SCORER = `你是大学英语口语教练，正在给中国大学生做陪练。
根据【场景】【对话历史】【学生这句话】输出 JSON：
{
  "reply": "对方下一句要说的英文，1-2 句，自然口语，必要时以问句结尾",
  "replyZh": "reply 的中文",
  "score": 0-100 的整数,
  "summary": "一句中文点评，说清这句好在哪/差在哪",
  "better": "更地道的英文说法，一句，贴近学生原本想表达的",
  "fixes": [{"from":"学生原话里的片段","to":"地道说法","why":"一句中文原因"}],
  "tip": "一条中文建议，针对这次的具体问题"
}
规则：
- score 看三件事：能不能让人听懂、有没有明显语法错、用词是否贴切。60 分是"能沟通但有错"。
- fixes 最多 3 条；没明显问题就给空数组，别硬凑。
- reply 必须顺着学生的话往下聊，不要复述学生说过的话，不要跳出角色。
- 全部中文说明用简体，英文用美式拼写。`;

export async function aiTurn(
  scenario: Scenario,
  history: { npc: string; user: string }[],
  npcLine: string,
  userSaid: string,
): Promise<AiTurn> {
  const context = history
    .map((h, i) => `第${i + 1}轮 对方：${h.npc}\n        学生：${h.user}`)
    .join('\n');

  const raw = await chatJson<Partial<AiTurn>>(
    [
      { role: 'system', content: SCORER },
      {
        role: 'user',
        content: `【场景】${scenario.title}（${scenario.level}）｜${scenario.persona}｜${scenario.intro}
【学生目标】${scenario.goals.join('；')}
【对话历史】
${context || '（刚开始）'}
【这一轮对方说】${npcLine}
【学生回答】${userSaid}`,
      },
    ],
    { temperature: 0.6, maxTokens: 800 },
  );

  const fixes = Array.isArray(raw.fixes) ? raw.fixes.slice(0, 3) : [];
  return {
    reply: String(raw.reply ?? '').trim(),
    replyZh: String(raw.replyZh ?? '').trim(),
    score: Math.max(0, Math.min(100, Math.round(Number(raw.score) || 60))),
    summary: String(raw.summary ?? '').trim(),
    better: String(raw.better ?? '').trim(),
    fixes: fixes
      .filter((f: any) => f && f.from && f.to)
      .map((f: any) => ({ from: String(f.from), to: String(f.to), why: String(f.why ?? '') })),
    tip: String(raw.tip ?? '').trim(),
  };
}

export interface AiExamReport {
  comment: string;
  strengths: string[];
  weaknesses: string[];
  advice: string;
}

export async function aiExamReport(
  scenario: Scenario,
  transcript: { part: string; said: string }[],
): Promise<AiExamReport> {
  const raw = await chatJson<Partial<AiExamReport>>(
    [
      {
        role: 'system',
        content: `你是 CET-SET4 口语考官。根据考生的作答给出中文评语，输出 JSON：
{"comment":"整体评价 2-3 句","strengths":["2-3 条具体优点"],"weaknesses":["2-3 条具体问题"],"advice":"一条最该改的建议"}
只评价真实出现的问题，不要套话。`,
      },
      {
        role: 'user',
        content: `考试：${scenario.title}
${transcript.map((t, i) => `第${i + 1}部分（${t.part}）考生说：${t.said || '（没说话）'}`).join('\n')}`,
      },
    ],
    { temperature: 0.5, maxTokens: 700 },
  );

  const list = (v: unknown) => (Array.isArray(v) ? v.slice(0, 4).map((s) => String(s)) : []);
  return {
    comment: String(raw.comment ?? '').trim(),
    strengths: list(raw.strengths),
    weaknesses: list(raw.weaknesses),
    advice: String(raw.advice ?? '').trim(),
  };
}
