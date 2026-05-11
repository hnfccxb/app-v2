'use client';

import { useCallback, useRef, useState } from 'react';

type GenMode = 'script' | 'novel';

type Phase = 'idle' | 'loading' | 'done' | 'error';

export function AiContentGenerator() {
  const [keywords, setKeywords] = useState('');
  const [mode, setMode] = useState<GenMode | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [content, setContent] = useState('');
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const busy = phase === 'loading';

  const generate = useCallback(async (m: GenMode) => {
    const k = keywords.trim();
    if (!k || busy) return;

    setError(null);
    setMode(m);
    setContent('');
    setPhase('loading');

    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;

    const timer = window.setTimeout(() => ac.abort(), 10_000);

    try {
      const res = await fetch('/api/ai-content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keywords: k, mode: m }),
        signal: ac.signal,
      });

      const data = (await res.json().catch(() => null)) as
        | { content?: unknown; error?: unknown }
        | null;

      if (!res.ok) {
        const msg =
          typeof data?.error === 'string' ? data.error : '生成失败，请重试。';
        throw new Error(msg);
      }

      const c = typeof data?.content === 'string' ? data.content.trim() : '';
      if (!c) throw new Error('返回内容为空，请重试。');

      setContent(c);
      setPhase('done');
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') {
        setError('已超过 10 秒，请检查网络或稍后重试。');
      } else {
        setError(e instanceof Error ? e.message : '生成失败，请稍后再试。');
      }
      setPhase('error');
    } finally {
      window.clearTimeout(timer);
    }
  }, [keywords, busy]);

  const copyAll = useCallback(async () => {
    if (!content) return;
    try {
      await navigator.clipboard.writeText(content);
    } catch {
      setError('复制失败，请长按文本手动复制。');
    }
  }, [content]);

  return (
    <div className="flex min-h-[100dvh] flex-col bg-(--color-background) text-(--color-foreground)">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 pb-8 pt-10">
        <header className="mb-8 text-center">
          <p className="font-mono text-xs tracking-[0.35em] text-(--color-gold)/80">
            AI STUDIO
          </p>
          <h1 className="mt-2 text-xl font-semibold tracking-tight text-white">
            内容生成器
          </h1>
          <p className="mt-2 text-sm text-white/45">关键词驱动 · 结构化输出</p>
        </header>

        <label className="sr-only" htmlFor="kw">
          关键词
        </label>
        <input
          id="kw"
          type="text"
          enterKeyHint="done"
          placeholder="输入关键词或主题…"
          value={keywords}
          disabled={busy}
          onChange={(e) => setKeywords(e.target.value)}
          className="w-full rounded-2xl border border-(--color-gold-border) bg-black/50 px-4 py-3.5 text-[15px] text-white outline-none ring-0 transition placeholder:text-white/35 focus:border-(--color-gold)/60 focus:bg-black/60 disabled:opacity-50"
        />

        <div className="mt-5 grid gap-3">
          <button
            type="button"
            disabled={busy || !keywords.trim()}
            onClick={() => void generate('script')}
            className="relative overflow-hidden rounded-2xl border border-(--color-gold-border) bg-linear-to-br from-[#1a1508] to-black py-4 text-[15px] font-medium text-(--color-gold) shadow-[0_0_0_1px_rgba(212,175,55,0.08)] transition active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
          >
            生成短视频脚本
          </button>
          <button
            type="button"
            disabled={busy || !keywords.trim()}
            onClick={() => void generate('novel')}
            className="relative overflow-hidden rounded-2xl border border-(--color-gold-border) bg-black/55 py-4 text-[15px] font-medium text-white/90 transition hover:border-(--color-gold)/40 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
          >
            生成爆款小说
          </button>
        </div>

        {busy ? (
          <div className="mt-10 flex flex-col items-center justify-center gap-4 py-6">
            <div
              className="relative h-14 w-14"
              aria-hidden
            >
              <div className="absolute inset-0 rounded-full border-2 border-white/10" />
              <div className="absolute inset-0 animate-spin rounded-full border-2 border-transparent border-t-(--color-gold)" />
              <div className="absolute inset-2 rounded-full bg-(--color-gold)/5" />
            </div>
            <p className="text-center text-sm text-white/55">
              {mode === 'novel' ? '正在构思小说结构…' : '正在撰写脚本结构…'}
            </p>
            <p className="text-xs text-white/35">约 10 秒内完成</p>
          </div>
        ) : null}

        {!busy && (content || error) ? (
          <section className="mt-8 flex flex-1 flex-col">
            {error ? (
              <div className="rounded-2xl border border-red-500/25 bg-red-950/30 px-4 py-3 text-sm text-red-100/90">
                {error}
              </div>
            ) : (
              <article className="rounded-2xl border border-(--color-gold-border) bg-black/40 p-4 text-[14px] leading-relaxed text-white/85 whitespace-pre-wrap">
                {content}
              </article>
            )}

            {content ? (
              <button
                type="button"
                onClick={() => void copyAll()}
                className="mt-6 w-full rounded-2xl border border-(--color-gold) bg-(--color-gold)/10 py-3.5 text-sm font-medium text-(--color-gold) transition active:bg-(--color-gold)/15"
              >
                一键复制
              </button>
            ) : null}
          </section>
        ) : null}

        {!busy && !content && !error ? (
          <p className="mt-auto pt-12 text-center text-xs text-white/30">
            内容由 AI 生成，请自行核实后使用
          </p>
        ) : null}
      </div>
    </div>
  );
}
