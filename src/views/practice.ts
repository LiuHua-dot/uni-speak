import { diffRepeat, reviewReply, starsFor } from '../lib/analyze';
import { aiReady } from '../lib/ai';
import { aiTurn } from '../lib/agent';
import { putSession, uid, type SessionRecord, type TurnResult } from '../lib/db';
import { countUp, popIn, slideIn } from '../lib/motion';
import { navigate } from '../lib/router';
import { loadPrefs, patchPrefs } from '../lib/store';
import { Listener, LevelMeter, speak, speechSupport, stopSpeaking } from '../lib/speech';
import { confirmDialog, esc, icon, mmss, starsMarkup, toast } from '../lib/ui';
import { CATEGORY_LABEL, SCENARIOS, type Scenario, type Turn } from '../data/scenarios';

type Mode = 'reply' | 'repeat';
type Phase = 'ask' | 'record' | 'review' | 'done';

interface TurnOutcome {
  turn: Turn;
  mode: Mode;
  transcript: string;
  score: number;
  note: string;
  missed: string[];
  chips: { word: string; state: 'ok' | 'miss' | 'extra' }[];
  issues: { from: string; to: string; why: string; label: string }[];
  keywordsHit: string[];
  tip: string;
}

function scoreTone(score: number): string {
  if (score >= 80) return 'var(--md-sys-color-primary)';
  if (score >= 55) return 'var(--md-sys-color-tertiary)';
  return 'var(--md-sys-color-error)';
}

const RECORD_AREA = `
  <p class="record-hint t-body-medium muted" data-el="hint">点一下说话</p>
  <div class="wave-wrap" data-el="wave-wrap"><canvas data-el="wave" width="640" height="96"></canvas></div>
  <div class="record-bar">
    <span class="timer t-title-medium" data-el="timer">00:00</span>
    <button class="mic-btn pressable" type="button" data-act="mic" data-el="mic" aria-label="开始录音">
      ${icon('mic', 30)}
    </button>
    <span class="record-side"></span>
  </div>
  <p class="transcript t-body-medium" data-el="transcript"></p>`;

export async function renderPractice(host: HTMLElement, scenarioId: string): Promise<void> {
  const scenario = SCENARIOS.find((s) => s.id === scenarioId);
  if (!scenario) {
    host.innerHTML = `<div class="page"><div class="empty"><h3>找不到这个场景</h3>
      <p>它可能已经被移除了。</p><md-filled-button data-act="home">回到首页</md-filled-button></div></div>`;
    host.addEventListener('click', (event) => {
      if ((event.target as HTMLElement).closest('[data-act="home"]')) navigate('/home');
    });
    return;
  }

  const prefs = await loadPrefs();
  const total = scenario.turns.length;

  let index = 0;
  let phase: Phase = 'ask' as Phase;
  let mode: Mode = scenario.turns[0].task;
  const isExam = scenario.exam === true;
  let outcomes: TurnOutcome[] = [];
  const dialogue: { en: string; zh?: string }[] = [];
  const history: { npc: string; user: string }[] = [];
  const startedAt = Date.now();

  let meter: LevelMeter | null = null;
  let listener: Listener | null = null;
  let raf = 0;
  let timerId = 0;
  let recordStart = 0;
  let hist: number[] = [];

  host.innerHTML = `
    <div class="page practice">
      <header class="pract-top">
        <button class="icon-round" type="button" data-act="exit" aria-label="退出练习">${icon('arrow_back')}</button>
        <div class="pract-progress">
          <md-linear-progress value="0" id="progress"></md-linear-progress>
          <span class="t-label-small muted" id="counter">1 / ${total}</span>
        </div>
        <span class="pract-tag t-label-medium">${CATEGORY_LABEL[scenario.category]}</span>
      </header>

      <section class="scene" id="scene">
        <div class="scene-head">
          <img class="avatar" src="./img/avatar.jpg" alt="" />
          <div class="scene-who">
            <b class="t-title-small">${esc(scenario.persona.split('·')[0].trim())}</b>
            <small class="muted t-body-small">${esc(scenario.persona)}</small>
          </div>
          <div class="scene-actions">
            <button class="icon-round" type="button" data-act="play" aria-label="再听一遍">${icon('volume_up')}</button>
            <button class="rate-btn" type="button" data-act="slow" aria-label="慢速播放">0.6×</button>
          </div>
        </div>

        <md-outlined-card class="line-card">
          <p class="line-en" id="line-en"></p>
          <p class="line-zh" id="line-zh" hidden></p>
          <button class="line-zh-toggle t-label-medium" type="button" data-act="zh" id="zh-toggle">显示中文</button>
        </md-outlined-card>

        <div class="mode-row">
          <md-filter-chip label="回答" data-mode="reply"></md-filter-chip>
          <md-filter-chip label="复述" data-mode="repeat"></md-filter-chip>
          <span class="mode-hint t-body-small muted" id="mode-hint"></span>
        </div>
      </section>

      <section class="record-area" id="record-area">${RECORD_AREA}</section>
      <section class="result" id="result" hidden></section>
      <section class="done" id="done" hidden></section>
    </div>`;

  const $ = <T extends Element = HTMLElement>(sel: string) => host.querySelector<T>(sel);
  const $$ = <T extends Element = HTMLElement>(sel: string) => Array.from(host.querySelectorAll<T>(sel));

  /* ---------- turn chrome ---------- */
  const setMode = () => {
    $$('md-filter-chip[data-mode]').forEach((chip) => {
      const el = chip as HTMLElement;
      el.hidden = isExam;
      (chip as any).selected = el.dataset.mode === mode;
    });
    const hint = $('#mode-hint');
    if (hint) {
      hint.textContent = isExam
        ? mode === 'repeat'
          ? '按考试要求朗读这段短文'
          : '按考试要求作答，全程不显示分数'
        : mode === 'repeat'
          ? '复述这句，练发音和连读'
          : '用你自己的话说';
    }
  };

  const showZh = (visible: boolean) => {
    const zh = $('#line-zh');
    const toggle = $('#zh-toggle');
    if (zh) zh.hidden = !visible;
    if (toggle) toggle.textContent = visible ? '隐藏中文' : '显示中文';
  };

  const playLine = async (rate?: number) => {
    const turn = scenario.turns[index];
    const btn = $('[data-act="play"]');
    btn?.classList.add('playing');
    await speak((dialogue[index] ?? { en: turn.npcEn }).en, rate ?? prefs.rate);
    btn?.classList.remove('playing');
  };

  const mountRecordArea = () => {
    const area = $('#record-area');
    if (!area) return;
    area.hidden = false;
    area.className = 'record-area';
    area.innerHTML = RECORD_AREA;
  };

  const hideResult = () => {
    const result = $('#result');
    if (result) {
      result.hidden = true;
      result.innerHTML = '';
    }
  };

  const paintTurn = () => {
    const turn = scenario.turns[index];
    mode = turn.task;
    phase = 'ask';

    const scene = $('#scene');
    if (scene) {
      scene.hidden = false;
      slideIn(scene, 'forward');
    }

    const line = dialogue[index] ?? { en: turn.npcEn, zh: turn.npcZh };
    ($('#line-en') as HTMLElement).textContent = line.en;
    ($('#line-zh') as HTMLElement).textContent = line.zh ?? turn.npcZh;
    showZh(prefs.showZh);
    ($('#counter') as HTMLElement).textContent = `${index + 1} / ${total}`;
    const progress = $('#progress') as any;
    if (progress) progress.value = (index / total) * 100;

    setMode();
    mountRecordArea();
    hideResult();
    if (prefs.autoPlay) void playLine();
  };

  /* ---------- recording ---------- */
  const drawWave = () => {
    const canvas = $<HTMLCanvasElement>('canvas[data-el="wave"]');
    const level = meter?.level() ?? 0;
    hist.push(level);
    if (hist.length > 56) hist.shift();
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const styles = getComputedStyle(document.documentElement);
        const primary = styles.getPropertyValue('--md-sys-color-primary').trim();
        const outline = styles.getPropertyValue('--md-sys-color-outline-variant').trim();
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        const bars = 56;
        const gap = 4;
        const barW = (canvas.width - gap * (bars - 1)) / bars;
        const mid = canvas.height / 2;
        for (let i = 0; i < bars; i++) {
          const value = hist[i] ?? 0;
          const amp = Math.pow(value, 0.7);
          const h = Math.max(3, amp * (canvas.height - 10));
          ctx.fillStyle = i === bars - 1 ? primary : outline;
          ctx.beginPath();
          ctx.roundRect(i * (barW + gap), mid - h / 2, barW, h, Math.min(barW / 2, 3));
          ctx.fill();
        }
      }
    }
    raf = requestAnimationFrame(drawWave);
  };

  const startRecording = async () => {
    if (phase === 'record') return;
    phase = 'record';
    recordStart = performance.now();
    hist = [];

    const area = $('#record-area');
    area?.classList.add('recording');
    const mic = $('[data-el="mic"]');
    if (mic) {
      mic.innerHTML = icon('stop', 30);
      mic.setAttribute('aria-label', '结束录音');
    }
    const hint = $('[data-el="hint"]');
    if (hint) hint.textContent = '正在听，说完点一下';
    const transcript = $('[data-el="transcript"]');
    if (transcript) transcript.textContent = '';

    stopSpeaking();
    meter = new LevelMeter();
    const micReady = await meter.start();

    // No microphone and no speech recognition (e.g. opened over file://):
    // don't fake a recording, go straight to typing the sentence.
    if (!micReady && !Listener.supported) {
      meter.stop();
      meter = null;
      phase = 'ask';
      area?.classList.remove('recording');
      if (mic) {
        mic.innerHTML = icon('mic', 30);
        mic.setAttribute('aria-label', '开始录音');
      }
      mountManualInput(scenario.turns[index]);
      return;
    }

    drawWave();

    timerId = window.setInterval(() => {
      const timer = $('[data-el="timer"]');
      if (timer) timer.textContent = mmss((performance.now() - recordStart) / 1000);
    }, 200);

    if (Listener.supported) {
      listener = new Listener({
        onText: (full) => {
          const node = $('[data-el="transcript"]');
          if (node) node.textContent = full;
        },
        onError: (code) => {
          if (code === 'denied') {
            toast('浏览器拦住了麦克风，允许后再试');
            return;
          }
          // Google 的识别服务连不上（国内最常见），别再让人干等，直接给打字入口
          if (code === 'network' || code === 'service-not-allowed' || code === 'audio-capture') {
            listener?.abort?.();
            listener = null;
            meter?.stop();
            meter = null;
            phase = 'ask';
            cancelAnimationFrame(raf);
            window.clearInterval(timerId);
            const area = $('#record-area');
            area?.classList.remove('recording');
            const mic = $('[data-el="mic"]');
            if (mic) {
              mic.innerHTML = icon('mic', 30);
              mic.setAttribute('aria-label', '开始录音');
            }
            const hint = $('[data-el="hint"]');
            if (hint) {
              hint.textContent =
                '连不上语音识别服务（国内网络访问不了 Google 的识别接口）。把你想说的话打出来就行，评分一样准。';
            }
            mountManualInput(scenario.turns[index]);
          }
        },
      });
      listener.start('en-US');
    }
  };

  const stopRecording = () => {
    if (phase !== 'record') return;
    phase = 'review';
    const elapsed = (performance.now() - recordStart) / 1000;
    cancelAnimationFrame(raf);
    window.clearInterval(timerId);
    listener?.stop();
    meter?.stop();
    meter = null;

    const timer = $('[data-el="timer"]');
    if (timer) timer.textContent = mmss(elapsed);
    const area = $('#record-area');
    area?.classList.remove('recording');
    const mic = $('[data-el="mic"]');
    if (mic) {
      mic.innerHTML = icon('mic', 30);
      mic.setAttribute('aria-label', '开始录音');
    }
    const hint = $('[data-el="hint"]');
    if (hint) hint.textContent = '处理中…';

    const captured = listener;
    window.setTimeout(() => {
      const text = captured?.final() ?? '';
      void evaluate(text);
    }, 420);
  };

  const showThinking = () => {
    const area = $('#record-area');
    if (area) area.hidden = true;
    const result = $('#result') as HTMLElement;
    result.hidden = false;
    result.innerHTML = `<div class="exam-step">
      <p class="t-body-medium muted">AI 正在看你这句…</p>
      <div style="margin-top:14px"><md-linear-progress indeterminate></md-linear-progress></div>
    </div>`;
  };

  const evaluate = async (transcript: string) => {
    const turn = scenario.turns[index];
    if (!transcript.trim()) {
      phase = 'ask';
      const hint = $('[data-el="hint"]');
      if (hint) {
        hint.textContent = Listener.supported
          ? '没识别到语音。浏览器的语音识别要连 Google 服务器，国内网络常常用不了——直接把你想说的话打出来。'
          : '没录到内容，再试一次';
      }
      // 不管浏览器"支不支持"，识别不出来就给打字入口，别让人卡在这
      mountManualInput(turn);
      return;
    }

    const line = dialogue[index] ?? { en: turn.npcEn, zh: turn.npcZh };

    // 复述：拿对方刚才那句做逐词对齐
    if (mode === 'repeat') {
      const outcome = buildRepeatOutcome({ ...turn, npcEn: line.en, targetEn: line.en }, transcript);
      outcomes = outcomes.filter((o) => o.turn.id !== turn.id);
      outcomes.push(outcome);
      showResult(outcome);
      return;
    }

    // 回答：有 AI 就让 AI 接话 + 点评
    if (aiReady()) {
      showThinking();
      try {
        const ai = await aiTurn(scenario, history, line.en, transcript);
        const outcome: TurnOutcome = {
          turn: {
            ...turn,
            npcEn: line.en,
            modelEn: ai.better || turn.modelEn,
            modelZh: '',
            tipZh: ai.tip || turn.tipZh,
          },
          mode: 'reply',
          transcript,
          score: ai.score,
          note: ai.summary || '说得下去，但还能更自然。',
          missed: [],
          chips: [],
          issues: ai.fixes.map((f) => ({ ...f, label: 'AI 建议' })),
          keywordsHit: [],
          tip: ai.tip || turn.tipZh,
        };
        outcomes = outcomes.filter((o) => o.turn.id !== turn.id);
        outcomes.push(outcome);
        history.push({ npc: line.en, user: transcript });
        if (ai.reply) dialogue[index + 1] = { en: ai.reply, zh: ai.replyZh };
        showResult(outcome);
        return;
      } catch (error) {
        toast((error as Error).message || 'AI 没接上，这次先用本地评分');
      }
    }

    const outcome = buildReplyOutcome(turn, transcript);
    outcomes = outcomes.filter((o) => o.turn.id !== turn.id);
    outcomes.push(outcome);
    showResult(outcome);
  };

  const buildRepeatOutcome = (turn: Turn, transcript: string): TurnOutcome => {
    const diff = diffRepeat(turn.targetEn ?? turn.npcEn, transcript);
    return {
      turn,
      mode: 'repeat',
      transcript,
      score: diff.score,
      note: diff.note,
      missed: diff.missed,
      chips: diff.chips,
      issues: [],
      keywordsHit: [],
      tip: turn.tipZh,
    };
  };

  const buildReplyOutcome = (turn: Turn, transcript: string): TurnOutcome => {
    const review = reviewReply(transcript, turn.keywords);
    return {
      turn,
      mode: 'reply',
      transcript,
      score: review.score,
      note: review.note,
      missed: review.keywordsMissed,
      chips: [],
      issues: review.issues.map((i) => ({ from: i.from, to: i.to, why: i.why, label: i.label })),
      keywordsHit: review.keywordsHit,
      tip: turn.tipZh,
    };
  };

  const mountManualInput = (turn: Turn) => {
    const area = $('#record-area');
    if (!area) return;
    area.innerHTML = `
      <p class="record-hint t-body-medium muted">这个浏览器不支持语音识别，把你说的话打出来也行。</p>
      <md-outlined-text-field label="我说的是…" type="textarea" rows="3" data-el="manual"></md-outlined-text-field>
      <div class="manual-actions"><md-filled-button data-act="manual-go">看看这句</md-filled-button></div>`;
    const go = () => {
      const value = ($('[data-el="manual"]') as any)?.value ?? '';
      if (!value.trim()) {
        toast('先写一句');
        return;
      }
      void evaluate(value);
    };
    $('[data-act="manual-go"]')?.addEventListener('click', go);
  };

  /* ---------- 考试模式：过程中只确认，最后统一出成绩单 ---------- */
  const examStepMarkup = (outcome: TurnOutcome): string => `
    <div class="exam-step">
      <p class="t-label-small muted">第 ${index + 1} 部分 · 共 ${total} 部分</p>
      <h2 class="t-title-large" style="margin:8px 0 6px">已录音</h2>
      <p class="t-body-medium muted">${esc(outcome.note)}</p>
      <p class="t-body-small muted" style="margin-top:6px">考试中不显示分数和参考表达，全部答完统一出成绩单。</p>
      <div class="result-actions">
        <md-filled-button data-act="next">${index === total - 1 ? '交卷看成绩' : '下一部分'}</md-filled-button>
      </div>
    </div>`;

  const examReport = (record: SessionRecord): string => {
    const reading = outcomes.find((o) => o.mode === 'repeat');
    const readingScore = reading ? reading.score : record.score;

    const issueCount = outcomes.reduce((n, o) => n + o.issues.length, 0);
    const kwTotal = outcomes.reduce((n, o) => n + o.keywordsHit.length + o.missed.length, 0);
    const kwHit = outcomes.reduce((n, o) => n + o.keywordsHit.length, 0);

    const words = outcomes.reduce((n, o) => n + o.transcript.trim().split(/\s+/).filter(Boolean).length, 0);
    const avgWords = outcomes.length ? words / outcomes.length : 0;
    const avgScore = outcomes.length
      ? outcomes.reduce((n, o) => n + o.score, 0) / outcomes.length
      : 0;
    const clamp = (v: number) => Math.round(Math.max(5, Math.min(100, v)));

    // 四个维度都以真实得分打底，再看各自的指标，避免"什么都不干也满分"
    const kwRate = kwTotal ? (kwHit / kwTotal) * 100 : avgScore;
    const dims = [
      { name: '朗读与发音', value: clamp(reading ? reading.score : avgScore) },
      { name: '流利度', value: clamp(avgScore * 0.7 + Math.min(100, avgWords * 3) * 0.3) },
      { name: '语法', value: clamp((100 - issueCount * 9) * 0.6 + avgScore * 0.4) },
      { name: '词汇与内容', value: clamp(kwRate * 0.6 + avgScore * 0.4) },
    ];
    const total = Math.round(dims.reduce((n, d) => n + d.value, 0) / dims.length);
    const band = total >= 85 ? 'A' : total >= 70 ? 'B' : total >= 55 ? 'C' : 'D';
    const cet = Math.round((total / 100) * 15 * 10) / 10;

    return `
      <div class="exam-report">
        <p class="t-label-medium muted">CET-SET4 模拟成绩单</p>
        <div class="exam-total">
          <b>${total}</b>
          <span>满分 100 · 等级 <strong>${band}</strong> · 折算 ${cet} / 15</span>
        </div>
        <div class="exam-dims">
          ${dims
            .map(
              (d) => `<div class="exam-dim">
                <span class="t-label-small">${d.name}</span>
                <div class="exam-bar"><i style="width:${d.value}%;background:${scoreTone(d.value)}"></i></div>
                <b class="t-label-large">${d.value}</b>
              </div>`,
            )
            .join('')}
        </div>
        <div class="done-turns">
          ${outcomes
            .map(
              (o, i) => `<div class="done-turn">
                <span class="t-label-medium">${i + 1}. ${o.mode === 'repeat' ? '朗读' : '作答'}</span>
                <b style="color:${scoreTone(o.score)}">${o.score}</b>
              </div>`,
            )
            .join('')}
        </div>
        <p class="t-body-small muted" style="margin-top:12px">
          ${issueCount ? `共发现 ${issueCount} 处表达或用法问题，详情在「记录」里。` : '没有发现明显的用法问题。'}
        </p>
        <div class="done-actions">
          <md-filled-button data-act="home">回到首页</md-filled-button>
          <md-text-button data-act="restart">再考一次</md-text-button>
        </div>
      </div>`;
  };

  /* ---------- result ---------- */
  const resultMarkup = (outcome: TurnOutcome): string => {
    if (isExam) return examStepMarkup(outcome);

    const score = outcome.score;
    const circumference = 2 * Math.PI * 44;
    const dash = (score / 100) * circumference;

    const chips = outcome.chips.length
      ? `<div class="word-chips">${outcome.chips
          .map((c) => `<span class="wchip wchip-${c.state}">${esc(c.word)}</span>`)
          .join('')}</div>`
      : '';

    const issues = outcome.issues.length
      ? `<div class="issue-list">${outcome.issues
          .map(
            (issue) => `<div class="issue">
              <span class="issue-tag t-label-small">${esc(issue.label)}</span>
              <p class="issue-text"><s>${esc(issue.from)}</s> → <b>${esc(issue.to)}</b></p>
              <p class="t-body-small muted">${esc(issue.why)}</p>
            </div>`,
          )
          .join('')}</div>`
      : '';

    const keywords =
      outcome.mode === 'reply' && (outcome.keywordsHit.length || outcome.missed.length)
        ? `<div class="kw-row">${outcome.keywordsHit
            .map((k) => `<span class="kw kw-hit">${esc(k)}</span>`)
            .join('')}${outcome.missed
            .map((k) => `<span class="kw kw-miss">${esc(k)}</span>`)
            .join('')}</div>`
        : '';

    return `
      <div class="result-head">
        <div class="score-ring">
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <circle class="ring-bg" cx="50" cy="50" r="44"></circle>
            <circle class="ring-fg" cx="50" cy="50" r="44"
              style="stroke:${scoreTone(score)};stroke-dasharray:${dash.toFixed(1)} ${circumference.toFixed(1)}"></circle>
          </svg>
          <span class="score-num t-headline-medium">0</span>
        </div>
        <div class="result-copy">
          <div class="result-stars">${starsMarkup(starsFor(score), 20)}</div>
          <p class="t-body-large">${esc(outcome.note)}</p>
        </div>
      </div>

      ${chips}
      ${keywords}
      ${issues}

      <div class="tip-box">${icon('lightbulb', 18)}<p class="t-body-medium">${esc(outcome.tip)}</p></div>

      <div class="model-box">
        <p class="t-label-small muted">参考表达</p>
        <p class="model-en t-body-large">${esc(outcome.turn.modelEn)}</p>
        <p class="t-body-small muted">${esc(outcome.turn.modelZh)}</p>
      </div>

      <div class="result-actions">
        <md-outlined-button data-act="again">${icon('replay', 18)}再说一次</md-outlined-button>
        <md-filled-button data-act="next">${index === total - 1 ? '看结果' : '下一轮'}</md-filled-button>
      </div>`;
  };

  const showResult = (outcome: TurnOutcome) => {
    const area = $('#record-area');
    if (area) area.hidden = true;
    const result = $('#result') as HTMLElement;
    result.hidden = false;
    result.innerHTML = resultMarkup(outcome);
    popIn(result);
    const num = result.querySelector<HTMLElement>('.score-num');
    if (num) countUp(num, outcome.score);    const top = result.getBoundingClientRect().top + window.scrollY - 16;
    window.scrollTo({ top, behavior: 'smooth' });
  };

  const nextTurn = () => {
    if (index >= total - 1) {
      void finish();
      return;
    }
    index += 1;
    paintTurn();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const finish = async () => {
    phase = 'done';
    hideResult();
    const scene = $('#scene');
    if (scene) scene.hidden = true;
    const area = $('#record-area');
    if (area) area.hidden = true;

    const score = outcomes.length
      ? Math.round(outcomes.reduce((sum, o) => sum + o.score, 0) / outcomes.length)
      : 0;
    const stars = starsFor(score);
    const endedAt = Date.now();
    const durationMs = endedAt - startedAt;

    const record: SessionRecord = {
      id: uid('s'),
      scenarioId: scenario.id,
      scenarioTitle: scenario.title,
      level: scenario.level,
      startedAt,
      endedAt,
      durationMs,
      score,
      stars,
      turns: outcomes.map<TurnResult>((o) => ({
        turnId: o.turn.id,
        npcEn: o.turn.npcEn,
        mode: o.mode,
        transcript: o.transcript,
        score: o.score,
        missed: o.missed,
        keywordsHit: o.keywordsHit,
        tip: o.tip,
      })),
    };

    await putSession(record);

    const done = $('#done') as HTMLElement;
    done.hidden = false;

    if (isExam) {
      done.innerHTML = examReport(record);
      popIn(done);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    done.innerHTML = `
      <img class="done-art" src="./img/cat.jpg" alt="" />
      <div class="done-stars">${starsMarkup(stars, 34)}</div>
      <h2 class="t-headline-small">练完了</h2>
      <p class="t-body-medium muted">${total} 轮 · ${mmss(durationMs / 1000)} · 平均 ${score} 分</p>
      <div class="done-turns">
        ${outcomes
          .map(
            (o, i) => `<div class="done-turn">
              <span class="t-label-medium">${i + 1}. ${esc(o.turn.npcEn.slice(0, 24))}…</span>
              <b style="color:${scoreTone(o.score)}">${o.score}</b>
            </div>`,
          )
          .join('')}
      </div>
      <div class="done-actions">
        <md-filled-button data-act="home">回到首页</md-filled-button>
        <md-text-button data-act="restart">再来一遍</md-text-button>
      </div>`;
    popIn(done);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  /* ---------- exit ---------- */
  const exit = async () => {
    if (phase !== 'done' && outcomes.length) {
      const ok = await confirmDialog({
        headline: '退出这次练习？',
        body: '已经说过的几轮不会存进记录。',
        confirmLabel: '退出',
        cancelLabel: '继续练',
      });
      if (!ok) return;
    }
    stopSpeaking();
    listener?.abort();
    meter?.stop();
    cancelAnimationFrame(raf);
    window.clearInterval(timerId);
    navigate('/home', true);
  };

  /* ---------- delegated events ---------- */
  host.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;

    const chip = target.closest<HTMLElement>('md-filter-chip[data-mode]');
    if (chip) {
      if (phase === 'record') return;
      mode = chip.dataset.mode as Mode;
      window.setTimeout(setMode, 0);
      return;
    }

    const el = target.closest<HTMLElement>('[data-act]');
    if (!el) return;
    const act = el.dataset.act;

    switch (act) {
      case 'exit':
        void exit();
        break;
      case 'play':
        void playLine();
        break;
      case 'slow':
        void playLine(prefs.rate * 0.62);
        break;
      case 'zh': {
        const zh = $('#line-zh') as HTMLElement;
        const visible = !zh.hidden;
        showZh(!visible);
        void patchPrefs({ showZh: !visible });
        break;
      }
      case 'mic':
        if (phase === 'record') stopRecording();
        else if (phase === 'ask') void startRecording();
        break;
      case 'manual-go':
        break;
      case 'again':
        hideResult();
        mountRecordArea();
        phase = 'ask';
        break;
      case 'next':
        nextTurn();
        break;
      case 'home':
        navigate('/home', true);
        break;
      case 'restart':
        index = 0;
        outcomes = [];
        const done = $('#done') as HTMLElement;
        done.hidden = true;
        done.innerHTML = '';
        paintTurn();
        break;
      default:
        break;
    }
  });

  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      document.removeEventListener('keydown', onKey);
      void exit();
    }
  };
  document.addEventListener('keydown', onKey);

  paintTurn();
  slideIn($('.practice') as HTMLElement, 'forward');
  if (!speechSupport.tts) toast('这个浏览器不能朗读，可以看文字');
}
