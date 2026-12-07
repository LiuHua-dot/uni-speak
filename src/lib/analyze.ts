/* Local evaluation. No network, no model calls — rules + alignment only. */

const CONTRACTIONS: Record<string, string> = {
  "i'm": 'i am',
  "you're": 'you are',
  "we're": 'we are',
  "they're": 'they are',
  "it's": 'it is',
  "that's": 'that is',
  "there's": 'there is',
  "what's": 'what is',
  "he's": 'he is',
  "she's": 'she is',
  "i've": 'i have',
  "we've": 'we have',
  "you've": 'you have',
  "they've": 'they have',
  "i'd": 'i would',
  "i'll": 'i will',
  "we'll": 'we will',
  "don't": 'do not',
  "doesn't": 'does not',
  "didn't": 'did not',
  "can't": 'can not',
  "couldn't": 'could not',
  "won't": 'will not',
  "wouldn't": 'would not',
  "isn't": 'is not',
  "aren't": 'are not',
  "wasn't": 'was not',
  "haven't": 'have not',
  "hasn't": 'has not',
  "let's": 'let us',
  "gonna": 'going to',
  "wanna": 'want to',
};

export function words(text: string): string[] {
  return (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9'\s-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .flatMap((w) => {
      const expanded = CONTRACTIONS[w];
      return expanded ? expanded.split(' ') : [w];
    });
}

export interface DiffChip {
  word: string;
  state: 'ok' | 'miss' | 'extra';
}

export interface RepeatDiff {
  chips: DiffChip[];
  matched: number;
  total: number;
  coverage: number;
  missed: string[];
  score: number;
  note: string;
}

function lcsAlign(target: string[], said: string[]): DiffChip[] {
  const n = target.length;
  const m = said.length;
  if (!n) return said.map((w) => ({ word: w, state: 'extra' as const }));

  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      dp[i][j] = target[i - 1] === said[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
    }
  }

  const chips: DiffChip[] = [];
  let i = n;
  let j = m;
  while (i > 0 && j > 0) {
    if (target[i - 1] === said[j - 1]) {
      chips.unshift({ word: target[i - 1], state: 'ok' });
      i--;
      j--;
    } else if (dp[i - 1][j] >= dp[i][j - 1]) {
      chips.unshift({ word: target[i - 1], state: 'miss' });
      i--;
    } else {
      chips.unshift({ word: said[j - 1], state: 'extra' });
      j--;
    }
  }
  while (i > 0) chips.unshift({ word: target[--i], state: 'miss' });
  while (j > 0) chips.unshift({ word: said[--j], state: 'extra' });
  return chips;
}

export function diffRepeat(target: string, said: string): RepeatDiff {
  const targetWords = words(target);
  const saidWords = words(said);
  const chips = lcsAlign(targetWords, saidWords);
  const matched = chips.filter((c) => c.state === 'ok').length;
  const total = targetWords.length;
  const coverage = total ? matched / total : 0;
  const missed = Array.from(new Set(chips.filter((c) => c.state === 'miss').map((c) => c.word)));

  let score: number;
  if (!saidWords.length) score = 0;
  else score = Math.round(Math.min(100, coverage * 100 * (saidWords.length > total * 2.4 ? 0.85 : 1)));

  return {
    chips,
    matched,
    total,
    coverage,
    missed,
    score,
    note:
      score >= 95
        ? '每个词都对上了。可以再听一遍原句，跟着调重音。'
        : score >= 75
          ? `缺了 ${missed.slice(0, 3).join('、')}。这类词多半是被连读吞掉了，慢速跟一遍。`
          : score >= 40
            ? '对上的部分不多。先看原句停顿的位置，按词组分组读一遍。'
            : '这次几乎没对上。先点“再听一遍”，跟着读完再录。',
  };
}

/* ---------------- reply review ---------------- */

export interface Issue {
  label: string;
  from: string;
  to: string;
  why: string;
}

const RULES: { re: RegExp; make: (m: RegExpExecArray) => Issue }[] = [
  {
    re: /\bI\s+(?:very|so)\s+(like|love|enjoy|want)\b/gi,
    make: (m) => ({ label: 'very 修饰动词', from: m[0], to: `I really ${m[1]}`, why: 'very 不修饰动词，用 really。' }),
  },
  {
    re: /\b(open|close)\s+the\s+(light|lights|tv|computer|aircon)\b/gi,
    make: (m) => ({
      label: '开关搭配',
      from: m[0],
      to: `${m[1].toLowerCase() === 'open' ? 'turn on' : 'turn off'} the ${m[2].toLowerCase()}`,
      why: '开、关电器用 turn on / turn off。',
    }),
  },
  {
    re: /\bhow\s+to\s+say\b/gi,
    make: (m) => ({ label: '疑问句式', from: m[0], to: 'how do you say', why: '问句要补助动词。' }),
  },
  {
    re: /\bI\s*(?:am|'m)\s+agree\b/gi,
    make: () => ({ label: 'be 动词多余', from: 'I am agree', to: 'I agree', why: 'agree 本身是动词。' }),
  },
  {
    re: /\bdiscuss\s+about\b/gi,
    make: (m) => ({ label: '介词多余', from: m[0], to: 'discuss', why: 'discuss 直接接内容。' }),
  },
  {
    re: /\baccording\s+to\s+(?:my\s+opinion|me)\b/gi,
    make: (m) => ({ label: '固定说法', from: m[0], to: 'in my opinion', why: '英文里没有 according to my opinion。' }),
  },
  {
    re: /\bthere\s+have\b/gi,
    make: () => ({ label: '存在句', from: 'there have', to: 'there are', why: '存在句用 there be。' }),
  },
  {
    re: /\bwait\s+me\b/gi,
    make: (m) => ({ label: '及物性', from: m[0], to: 'wait for me', why: 'wait 接人要加 for。' }),
  },
  {
    re: /\bexplain\s+me\b/gi,
    make: (m) => ({ label: '及物性', from: m[0], to: 'explain to me', why: 'explain 不能直接接人。' }),
  },
  {
    re: /\bI\s+think\s+(?:it|that|this)\s+is\s+not\b/gi,
    make: (m) => ({ label: '否定前移', from: m[0], to: "I don't think it is", why: '英文习惯把否定提前。' }),
  },
  {
    re: /\b(?:I|we|they|you)\s+(?:no|not)\s+have\b/gi,
    make: (m) => ({ label: '否定助动词', from: m[0], to: m[0].replace(/\s+(?:no|not)\s+have/i, " don't have"), why: '「没有」是 don’t have。' }),
  },
  {
    re: /\bgo\s+to\s+home\b/gi,
    make: () => ({ label: '介词多余', from: 'go to home', to: 'go home', why: 'home 前面不加 to。' }),
  },
  {
    re: /\b(I am|I'm|he is|she is)\s+(student|teacher|freshman|senior|junior)\b/gi,
    make: (m) => ({
      label: '漏冠词',
      from: m[0],
      to: `${m[1]} a ${m[2]}`,
      why: '可数名词单数前面要有冠词。',
    }),
  },
];

const FILLERS = ['um', 'uh', 'er', 'like', 'actually', 'basically', 'just'];

export interface ReplyReview {
  wordCount: number;
  keywordsHit: string[];
  keywordsMissed: string[];
  fillers: { word: string; count: number }[];
  issues: Issue[];
  score: number;
  note: string;
}

export function reviewReply(text: string, keywords: string[]): ReplyReview {
  const said = words(text);
  const wordCount = said.length;
  const lower = ` ${said.join(' ')} `;

  const keywordsHit = keywords.filter((k) => lower.includes(` ${k.toLowerCase()} `) || (k.includes(' ') && lower.includes(k.toLowerCase())));
  const keywordsMissed = keywords.filter((k) => !keywordsHit.includes(k));

  const fillers = FILLERS.map((w) => ({
    word: w,
    count: said.filter((t) => t === w).length,
  })).filter((f) => f.count > 0);

  const issues: Issue[] = [];
  for (const rule of RULES) {
    const re = new RegExp(rule.re.source, rule.re.flags);
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      issues.push(rule.make(m));
      if (!rule.re.global) break;
    }
  }

  const keywordPart = keywords.length ? keywordsHit.length / keywords.length : 1;
  const lengthPart = Math.min(1, wordCount / 16);
  const issuePenalty = Math.min(1, issues.length * 0.18);
  const fillerCount = fillers.reduce((sum, f) => sum + f.count, 0);
  const fillerRatio = wordCount ? fillerCount / wordCount : 0;

  let score = 0;
  if (wordCount >= 2) {
    score = Math.round(
      keywordPart * 45 + lengthPart * 30 + (1 - issuePenalty) * 18 + Math.max(0, 1 - fillerRatio * 6) * 7,
    );
  }
  score = Math.max(0, Math.min(100, score));

  let note: string;
  if (wordCount < 3) note = '没有听到完整的句子，再说一次。';
  else if (issues.length) note = `「${issues[0].from}」改成「${issues[0].to}」就对了。`;
  else if (keywordsMissed.length) note = `还没提到 ${keywordsMissed.slice(0, 2).join('、')}，补上就完整了。`;
  else if (wordCount < 8) note = '意思到了，但句子偏短。加一句原因或例子。';
  else if (fillerCount > 2) note = '中间停顿词有点多，想好再说会更顺。';
  else note = '表达完整，可以再换一种说法试试。';

  return { wordCount, keywordsHit, keywordsMissed, fillers, issues, score, note };
}

export function starsFor(score: number): number {
  if (score >= 85) return 3;
  if (score >= 65) return 2;
  if (score > 0) return 1;
  return 0;
}
