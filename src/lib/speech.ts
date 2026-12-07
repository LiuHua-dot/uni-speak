/* Speech: synthesis for the scene line, recognition for the learner. */

const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;

type Rec = any;

const RecognitionCtor: Rec =
  typeof window !== 'undefined'
    ? (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition ?? null
    : null;

export const speechSupport = {
  tts: !!synth,
  stt: !!RecognitionCtor,
  mic: !!(navigator.mediaDevices?.getUserMedia),
};

let cachedVoice: SpeechSynthesisVoice | null = null;

function pickVoice(lang = 'en-US'): SpeechSynthesisVoice | null {
  if (!synth) return null;
  if (cachedVoice) return cachedVoice;
  const voices = synth.getVoices() ?? [];
  const same = voices.filter((v) => v.lang?.toLowerCase().startsWith(lang.slice(0, 2)));
  const preferred = same.find((v) => /Google|Samantha|Natural|Premium|Serena|Daniel|Alex|Zira/i.test(v.name));
  cachedVoice = preferred ?? same[0] ?? null;
  return cachedVoice;
}

/** Chrome 的 voice 列表是异步填的，第一次调用经常是空的。 */
function ensureVoices(timeout = 900): Promise<void> {
  if (!synth) return Promise.resolve();
  if ((synth.getVoices() ?? []).length > 0) return Promise.resolve();
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    try {
      synth.addEventListener('voiceschanged', done, { once: true });
    } catch {
      /* noop */
    }
    setTimeout(done, timeout);
  });
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

let currentUtterance: SpeechSynthesisUtterance | null = null;

export async function speak(text: string, rate = 0.95): Promise<void> {
  if (!synth) return;

  await ensureVoices();
  cachedVoice = null;

  // Chrome 的坑：cancel() 后同一帧立刻 speak()，这句会被吞掉。
  if (synth.speaking || synth.pending) {
    synth.cancel();
    await wait(90);
  }
  try {
    synth.resume();
  } catch {
    /* noop */
  }

  await new Promise<void>((resolve) => {
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'en-US';
    utter.rate = rate;
    utter.pitch = 1;
    const voice = pickVoice();
    if (voice) utter.voice = voice;

    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    utter.onend = done;
    utter.onerror = done;
    currentUtterance = utter;
    try {
      synth.speak(utter);
    } catch {
      done();
    }
    // 有些引擎不触发 onend
    setTimeout(done, Math.max(3000, text.length * 110));
  });
}

export function stopSpeaking(): void {
  try {
    synth?.cancel();
  } catch {
    /* noop */
  }
  currentUtterance = null;
}

export function speaking(): boolean {
  return !!synth?.speaking && !!currentUtterance;
}

export interface ListenHandlers {
  onText?: (full: string, interim: string) => void;
  onEnd?: (finalText: string) => void;
  onError?: (code: string) => void;
}

export class Listener {
  private rec: any = null;
  private text = '';
  private active = false;
  private dead = false;

  constructor(private handlers: ListenHandlers = {}) {}

  static get supported(): boolean {
    return !!RecognitionCtor;
  }

  start(lang = 'en-US'): boolean {
    if (!RecognitionCtor) return false;
    const rec = new RecognitionCtor();
    this.rec = rec;
    this.text = '';
    this.active = true;
    this.dead = false;

    rec.lang = lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    rec.onresult = (event: any) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) this.text += result[0].transcript + ' ';
        else interim += result[0].transcript;
      }
      const full = (this.text + interim).replace(/\s+/g, ' ').trim();
      this.handlers.onText?.(full, interim.trim());
    };

    rec.onerror = (event: any) => {
      const code = String(event?.error ?? 'error');
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        this.dead = true;
        this.active = false;
        this.handlers.onError?.('denied');
      } else if (code !== 'no-speech' && code !== 'aborted') {
        this.handlers.onError?.(code);
      }
    };

    rec.onend = () => {
      if (this.active && !this.dead) {
        try {
          rec.start();
          return;
        } catch {
          /* fallthrough */
        }
      }
      this.handlers.onEnd?.(this.final());
    };

    try {
      rec.start();
      return true;
    } catch {
      this.active = false;
      return false;
    }
  }

  final(): string {
    return this.text.replace(/\s+/g, ' ').trim();
  }

  stop(): void {
    this.active = false;
    try {
      this.rec?.stop();
    } catch {
      /* noop */
    }
  }

  abort(): void {
    this.active = false;
    this.dead = true;
    try {
      this.rec?.abort();
    } catch {
      /* noop */
    }
  }
}

/** Rough loudness 0..1 from the microphone, used for the recording bars. */
export class LevelMeter {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private data: Uint8Array | null = null;
  private stream: MediaStream | null = null;

  async start(): Promise<boolean> {
    if (!navigator.mediaDevices?.getUserMedia) return false;
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const Ctx = window.AudioContext ?? (window as any).webkitAudioContext;
      this.ctx = new Ctx();
      const source = this.ctx.createMediaStreamSource(this.stream);
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 512;
      this.analyser.smoothingTimeConstant = 0.7;
      source.connect(this.analyser);
      this.data = new Uint8Array(this.analyser.fftSize);
      return true;
    } catch {
      this.stop();
      return false;
    }
  }

  level(): number {
    if (!this.analyser || !this.data) return 0;
    this.analyser.getByteTimeDomainData(this.data as unknown as Uint8Array<ArrayBuffer>);
    let sum = 0;
    for (let i = 0; i < this.data.length; i++) {
      const v = (this.data[i] - 128) / 128;
      sum += v * v;
    }
    return Math.min(1, Math.sqrt(sum / this.data.length) * 3.2);
  }

  stop(): void {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.analyser = null;
    this.data = null;
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
