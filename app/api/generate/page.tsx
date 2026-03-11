'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

type VoiceId = 'midnight' | 'hook' | 'sigma' | 'reddit';

type VoiceOption = {
  id: VoiceId;
  title: string;
  vibe: string;
  useCase: string;
};

const VOICES: VoiceOption[] = [
  {
    id: 'midnight',
    title: '【午夜悬疑】',
    vibe: '深沉男低音',
    useCase: '适合真实犯罪/奇闻',
  },
  {
    id: 'hook',
    title: '【百万钩子】',
    vibe: '极具活力的女声',
    useCase: '适合开箱/带货',
  },
  {
    id: 'sigma',
    title: '【西格玛哲理】',
    vibe: '冷酷男声',
    useCase: '适合鸡汤/语录',
  },
  {
    id: 'reddit',
    title: '【Reddit 故事】',
    vibe: '讲故事的慵懒男声',
    useCase: '适合长文叙事/论坛故事',
  },
];

function classNames(...xs: Array<string | false | null | undefined>) {
  return xs.filter(Boolean).join(' ');
}

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function createSineWavUrl(opts?: { durationSec?: number; freqHz?: number }) {
  const durationSec = opts?.durationSec ?? 2.2;
  const freqHz = opts?.freqHz ?? 220;
  const sampleRate = 44100;
  const numSamples = Math.floor(durationSec * sampleRate);

  // 16-bit PCM mono WAV
  const bytesPerSample = 2;
  const blockAlign = bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = numSamples * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM fmt chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // channels
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // bits
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const fadeIn = Math.floor(sampleRate * 0.02);
  const fadeOut = Math.floor(sampleRate * 0.05);
  const twoPi = Math.PI * 2;
  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    let amp = 0.12;
    if (i < fadeIn) amp *= i / fadeIn;
    if (i > numSamples - fadeOut) amp *= (numSamples - i) / fadeOut;
    const s = Math.sin(twoPi * freqHz * t) * amp;
    const pcm = Math.round(clamp(s, -1, 1) * 32767);
    view.setInt16(offset, pcm, true);
    offset += 2;
  }

  const blob = new Blob([buffer], { type: 'audio/wav' });
  return URL.createObjectURL(blob);
}

export default function Page() {
  const [selectedVoice, setSelectedVoice] = useState<VoiceId>('hook');
  const [script, setScript] = useState(
    '你绝对不敢相信，在太平洋深处隐藏着这样一个秘密……',
  );
  const [isGenerating, setIsGenerating] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const tickRef = useRef<number | null>(null);

  const canGenerate = useMemo(() => {
    return !!selectedVoice && script.trim().length > 0 && !isGenerating;
  }, [selectedVoice, script, isGenerating]);

  const voiceMeta = useMemo(() => {
    return VOICES.find((v) => v.id === selectedVoice) ?? VOICES[0];
  }, [selectedVoice]);

  useEffect(() => {
    return () => {
      if (tickRef.current) window.clearInterval(tickRef.current);
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!audioUrl) return;
    return () => {
      URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  const stopTicker = () => {
    if (tickRef.current) {
      window.clearInterval(tickRef.current);
      tickRef.current = null;
    }
  };

  const startTicker = () => {
    stopTicker();
    tickRef.current = window.setInterval(() => {
      const a = audioRef.current;
      if (!a || !Number.isFinite(a.duration) || a.duration <= 0) return;
      setProgress(a.currentTime / a.duration);
    }, 80);
  };

  const resetPlaybackUi = () => {
    stopTicker();
    setIsPlaying(false);
    setProgress(0);
    const a = audioRef.current;
    if (a) {
      a.pause();
      a.currentTime = 0;
    }
  };

  const onGenerate = async () => {
    if (!canGenerate) return;
    setIsGenerating(true);
    resetPlaybackUi();
    setAudioUrl(null);

    await new Promise((r) => window.setTimeout(r, 2000));

    const freq =
      selectedVoice === 'midnight'
        ? 140
        : selectedVoice === 'sigma'
          ? 180
          : selectedVoice === 'reddit'
            ? 160
            : 220;
    setAudioUrl(createSineWavUrl({ durationSec: 2.4, freqHz: freq }));
    setIsGenerating(false);
  };

  const togglePlay = async () => {
    const a = audioRef.current;
    if (!a) return;
    if (!audioUrl) return;

    if (isPlaying) {
      a.pause();
      setIsPlaying(false);
      stopTicker();
      return;
    }

    try {
      await a.play();
      setIsPlaying(true);
      startTicker();
    } catch {
      // Autoplay might be blocked; keep UI stable.
      setIsPlaying(false);
      stopTicker();
    }
  };

  const onScrub = (v: number) => {
    const a = audioRef.current;
    if (!a || !Number.isFinite(a.duration) || a.duration <= 0) return;
    const next = clamp(v, 0, 1);
    a.currentTime = next * a.duration;
    setProgress(next);
  };

  const onDownload = async () => {
    if (!audioUrl) return;
    const a = document.createElement('a');
    a.href = audioUrl;
    a.download = `ViralVoiceAI-${voiceMeta.id}.wav`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  return (
    <div className="min-h-screen bg-black text-white selection:bg-fuchsia-500/40 selection:text-white">
      <style jsx global>{`
        @keyframes vvGlow {
          0%,
          100% {
            filter: drop-shadow(0 0 10px rgba(168, 85, 247, 0.35))
              drop-shadow(0 0 30px rgba(59, 130, 246, 0.2));
          }
          50% {
            filter: drop-shadow(0 0 18px rgba(168, 85, 247, 0.6))
              drop-shadow(0 0 40px rgba(59, 130, 246, 0.35));
          }
        }
        @keyframes vvBreath {
          0%,
          100% {
            transform: translateZ(0) scale(1);
            filter: drop-shadow(0 0 0 rgba(168, 85, 247, 0.0));
            opacity: 0.92;
          }
          50% {
            transform: translateZ(0) scale(1.01);
            filter: drop-shadow(0 0 22px rgba(168, 85, 247, 0.55))
              drop-shadow(0 0 38px rgba(59, 130, 246, 0.35));
            opacity: 1;
          }
        }
        @keyframes vvWave {
          0% {
            background-position: 0% 50%;
          }
          100% {
            background-position: 200% 50%;
          }
        }
        @keyframes vvSpin {
          to {
            transform: rotate(360deg);
          }
        }
      `}</style>

      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute left-1/2 top-[-240px] h-[520px] w-[520px] -translate-x-1/2 rounded-full bg-gradient-to-br from-fuchsia-500/25 via-indigo-500/10 to-cyan-400/10 blur-3xl" />
        <div className="absolute bottom-[-260px] right-[-180px] h-[520px] w-[520px] rounded-full bg-gradient-to-tr from-cyan-400/18 via-blue-500/12 to-fuchsia-500/18 blur-3xl" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(168,85,247,0.14),transparent_40%),radial-gradient(circle_at_70%_35%,rgba(59,130,246,0.12),transparent_45%),radial-gradient(circle_at_50%_90%,rgba(34,211,238,0.10),transparent_40%)]" />
        <div className="absolute inset-0 opacity-[0.16] [background-image:linear-gradient(to_right,rgba(255,255,255,0.06)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.06)_1px,transparent_1px)] [background-size:40px_40px]" />
      </div>

      <header className="relative mx-auto w-full max-w-6xl px-5 pt-6">
        <nav className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className="select-none font-mono text-lg font-semibold tracking-tight"
              style={{ animation: 'vvGlow 2.8s ease-in-out infinite' }}
            >
              <span className="bg-gradient-to-r from-fuchsia-400 via-purple-300 to-cyan-300 bg-clip-text text-transparent">
                ViralVoice.AI
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden items-center rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-white/70 backdrop-blur md:flex">
              剩余额度：<span className="ml-1 text-white/90">3/3</span>
            </div>
            <button
              type="button"
              className="rounded-full bg-gradient-to-b from-amber-300 to-amber-500 px-4 py-2 text-sm font-semibold text-black shadow-[0_0_0_1px_rgba(251,191,36,0.35),0_10px_30px_rgba(251,191,36,0.20)] transition hover:brightness-110 active:brightness-95"
            >
              升级 PRO
            </button>
          </div>
        </nav>
      </header>

      <main className="relative mx-auto w-full max-w-6xl px-5 pb-20 pt-10">
        <section className="mb-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-white/70 backdrop-blur">
            <span className="h-1.5 w-1.5 rounded-full bg-fuchsia-400 shadow-[0_0_18px_rgba(168,85,247,0.9)]" />
            为无脸短视频创作者打造的情感语音引擎
          </div>

          <h1 className="mt-5 text-balance text-4xl font-extrabold tracking-tight sm:text-5xl lg:text-6xl">
            <span className="bg-gradient-to-r from-fuchsia-400 via-purple-300 to-cyan-300 bg-clip-text text-transparent">
              爆款制造机：专为无脸短视频训练的 AI 声音
            </span>
          </h1>

          <p className="mt-4 max-w-3xl text-pretty text-sm leading-7 text-white/60 sm:text-base">
            丢掉剪映那些烂大街的机器音。用极具煽动性的情感语音，让你的 TikTok/Shorts
            完播率飙升 300%。
          </p>
        </section>

        <section className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 shadow-[0_0_0_1px_rgba(255,255,255,0.02),0_25px_60px_rgba(0,0,0,0.6)] backdrop-blur">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <div className="text-sm font-semibold text-white/90">模块 A：声音挑选</div>
                  <div className="mt-1 text-xs text-white/50">选择一个“爆款声线模板”</div>
                </div>
                <div className="rounded-full border border-white/10 bg-black/30 px-3 py-1 text-xs text-white/60">
                  已选：<span className="text-white/85">{voiceMeta.title}</span>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {VOICES.map((v) => {
                  const active = v.id === selectedVoice;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setSelectedVoice(v.id)}
                      className={classNames(
                        'group relative rounded-xl border bg-black/30 p-4 text-left transition',
                        'border-white/10 hover:border-white/20',
                        active &&
                          'border-fuchsia-400/70 shadow-[0_0_0_1px_rgba(168,85,247,0.35),0_0_40px_rgba(168,85,247,0.12)]',
                      )}
                    >
                      <div
                        className={classNames(
                          'pointer-events-none absolute inset-0 rounded-xl opacity-0 transition',
                          active && 'opacity-100',
                        )}
                        style={{
                          background:
                            'radial-gradient(circle at 30% 20%, rgba(168,85,247,0.18), transparent 55%), radial-gradient(circle at 80% 70%, rgba(34,211,238,0.12), transparent 55%)',
                        }}
                      />
                      <div className="relative">
                        <div className="text-sm font-semibold text-white/90">{v.title}</div>
                        <div className="mt-1 text-xs text-white/55">{v.vibe}</div>
                        <div className="mt-3 text-xs text-white/45">{v.useCase}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 shadow-[0_0_0_1px_rgba(255,255,255,0.02),0_25px_60px_rgba(0,0,0,0.6)] backdrop-blur">
              <div className="mb-4">
                <div className="text-sm font-semibold text-white/90">模块 B：文案输入区</div>
                <div className="mt-1 text-xs text-white/50">
                  写出你的“钩子 + 反转 + 结尾引导”，AI 会注入情绪与节奏
                </div>
              </div>

              <textarea
                value={script}
                onChange={(e) => setScript(e.target.value)}
                rows={7}
                placeholder="在此输入你的爆款文案，支持中英文... (例如：你绝对不敢相信，在太平洋深处隐藏着这样一个秘密...)"
                className={classNames(
                  'w-full resize-none rounded-2xl border border-white/10 bg-black/40 px-4 py-4',
                  'text-sm leading-7 text-white/90 placeholder:text-white/30',
                  'shadow-[inset_0_0_0_1px_rgba(255,255,255,0.02)] outline-none',
                  'focus:border-fuchsia-400/50 focus:shadow-[0_0_0_1px_rgba(168,85,247,0.25),0_0_40px_rgba(59,130,246,0.10)]',
                )}
              />

              <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="text-xs text-white/45">
                  <span className="text-white/60">提示：</span>
                  前 1.5 秒务必“强钩子”；中段给信息密度；结尾给互动指令。
                </div>
                <div className="text-xs text-white/45">
                  字数：<span className="text-white/70">{script.trim().length}</span>
                </div>
              </div>

              <div className="mt-6">
                <button
                  type="button"
                  onClick={onGenerate}
                  disabled={!canGenerate}
                  className={classNames(
                    'relative w-full overflow-hidden rounded-2xl px-6 py-5 text-base font-semibold',
                    'transition active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60',
                    'bg-gradient-to-r from-fuchsia-500 via-indigo-500 to-cyan-400 text-white',
                  )}
                  style={{ animation: !isGenerating ? 'vvBreath 2.1s ease-in-out infinite' : undefined }}
                >
                  <span className="pointer-events-none absolute inset-0 opacity-70 [background:radial-gradient(circle_at_20%_10%,rgba(255,255,255,0.25),transparent_45%),radial-gradient(circle_at_80%_70%,rgba(255,255,255,0.18),transparent_50%)]" />
                  <span className="pointer-events-none absolute inset-0 opacity-40 [background-image:linear-gradient(90deg,transparent,rgba(255,255,255,0.25),transparent)] [background-size:220px_100%] [background-position:-220px_0] motion-safe:animate-[vvWave_1.8s_linear_infinite]" />

                  <span className="relative inline-flex items-center justify-center gap-3">
                    {isGenerating ? (
                      <>
                        <span
                          className="h-5 w-5 rounded-full border-2 border-white/30 border-t-white"
                          style={{ animation: 'vvSpin 0.8s linear infinite' }}
                        />
                        AI 情感注入中...
                      </>
                    ) : (
                      '一键生成爆款音频'
                    )}
                  </span>
                </button>

                {audioUrl ? (
                  <div className="mt-6 rounded-2xl border border-white/10 bg-white/10 p-4 shadow-[0_0_0_1px_rgba(255,255,255,0.03),0_30px_80px_rgba(0,0,0,0.65)] backdrop-blur-xl">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white/90">
                          生成成功 · {voiceMeta.title}{' '}
                          <span className="text-white/50">（Demo）</span>
                        </div>
                        <div className="mt-1 truncate text-xs text-white/55">
                          {voiceMeta.vibe} · {voiceMeta.useCase}
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={togglePlay}
                          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-black/40 text-white/85 shadow-[0_0_0_1px_rgba(255,255,255,0.02)] transition hover:border-white/20"
                          aria-label={isPlaying ? '暂停' : '播放'}
                        >
                          {isPlaying ? (
                            <div className="flex gap-1">
                              <span className="h-4 w-1 rounded bg-white/85" />
                              <span className="h-4 w-1 rounded bg-white/85" />
                            </div>
                          ) : (
                            <div className="ml-0.5 h-0 w-0 border-b-[8px] border-l-[14px] border-t-[8px] border-b-transparent border-l-white/85 border-t-transparent" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={onDownload}
                          className="rounded-xl bg-gradient-to-b from-emerald-400 to-emerald-600 px-4 py-2 text-sm font-semibold text-black shadow-[0_0_0_1px_rgba(16,185,129,0.35),0_14px_40px_rgba(16,185,129,0.20)] transition hover:brightness-110 active:brightness-95"
                        >
                          下载 MP3
                        </button>
                      </div>
                    </div>

                    <div className="mt-4">
                      <div
                        className="relative h-12 w-full cursor-pointer overflow-hidden rounded-2xl border border-white/10 bg-black/40"
                        onClick={(e) => {
                          const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
                          const x = (e.clientX - rect.left) / rect.width;
                          onScrub(x);
                        }}
                        role="slider"
                        aria-label="进度条"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.round(progress * 100)}
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'ArrowLeft') onScrub(progress - 0.03);
                          if (e.key === 'ArrowRight') onScrub(progress + 0.03);
                          if (e.key === ' ') {
                            e.preventDefault();
                            void togglePlay();
                          }
                        }}
                      >
                        <div
                          className="absolute inset-0 opacity-90"
                          style={{
                            background:
                              'linear-gradient(90deg, rgba(168,85,247,0.0), rgba(168,85,247,0.35), rgba(34,211,238,0.25), rgba(168,85,247,0.0))',
                            backgroundSize: '220% 100%',
                            animation: 'vvWave 1.6s linear infinite',
                          }}
                        />
                        <div className="absolute inset-0 opacity-25 [background-image:linear-gradient(to_right,rgba(255,255,255,0.10)_1px,transparent_1px)] [background-size:14px_100%]" />

                        <div
                          className="absolute left-0 top-0 h-full bg-gradient-to-r from-fuchsia-400/55 via-indigo-400/45 to-cyan-300/45"
                          style={{ width: `${Math.round(progress * 100)}%` }}
                        />

                        <div
                          className="absolute top-1/2 h-6 w-6 -translate-y-1/2 rounded-full border border-white/20 bg-white/10 backdrop-blur"
                          style={{ left: `calc(${Math.round(progress * 100)}% - 12px)` }}
                        />
                        <div className="absolute bottom-2 right-3 text-[11px] text-white/60">
                          {Math.round(progress * 100)}%
                        </div>
                      </div>
                      <audio
                        ref={(el) => {
                          audioRef.current = el;
                          if (!el) return;
                          el.onended = () => {
                            setIsPlaying(false);
                            stopTicker();
                            setProgress(1);
                            window.setTimeout(() => setProgress(0), 250);
                          };
                          el.onpause = () => {
                            setIsPlaying(false);
                            stopTicker();
                          };
                          el.onplay = () => {
                            setIsPlaying(true);
                            startTicker();
                          };
                        }}
                        src={audioUrl ?? undefined}
                        preload="auto"
                      />
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="relative mx-auto w-full max-w-6xl px-5 pb-10 text-xs text-white/35">
        <div className="flex flex-col gap-2 border-t border-white/10 pt-6 sm:flex-row sm:items-center sm:justify-between">
          <div>© {new Date().getFullYear()} ViralVoice.AI · 极简暗黑科技风</div>
          <div className="text-white/30">
            Demo 页面：点击生成后为本地合成音频（用于展示 UI 与交互）
          </div>
        </div>
      </footer>
    </div>
  );
}
