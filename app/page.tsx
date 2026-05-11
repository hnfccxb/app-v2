'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { MonetizationLoopPanel } from './components/MonetizationLoopPanel';
import { ResultPanel, type ContentResult } from './components/ResultPanel';
import { Workbench } from './components/Workbench';

type Phase = 'idle' | 'scouting' | 'ready' | 'generating' | 'done' | 'error';

function getErrorMessage(x: unknown): string | null {
  if (!x || typeof x !== 'object') return null;
  const r = x as Record<string, unknown>;
  return typeof r.error === 'string' ? r.error : null;
}

function isContentResult(x: unknown): x is ContentResult {
  if (!x || typeof x !== 'object') return false;
  const r = x as Record<string, unknown>;
  return (
    typeof r.xhs_copy === 'string' &&
    typeof r.video_script === 'string' &&
    typeof r.seed_image_prompt === 'string'
  );
}

export default function Page() {
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [selectedTitle, setSelectedTitle] = useState<string | null>(null);
  const [result, setResult] = useState<ContentResult | null>(null);
  const [scoutNonce, setScoutNonce] = useState(0);

  const abortRef = useRef<AbortController | null>(null);

  const canScout = useMemo(
    () => phase !== 'scouting' && phase !== 'generating',
    [phase],
  );

  const canGenerate = useMemo(
    () => !!selectedTitle && phase !== 'scouting' && phase !== 'generating',
    [selectedTitle, phase],
  );

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  const onScout = () => {
    if (!canScout) return;
    setError(null);
    setSelectedTitle(null);
    setResult(null);
    setPhase('scouting');
    setScoutNonce((x) => x + 1);
  };

  const onSelectTitle = async (t: string) => {
    setSelectedTitle(t);
    setResult(null);
    setError(null);

    if (!t) return;
    if (!canGenerate) return;

    setPhase('generating');
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;

    try {
      const res = await fetch('/api/content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: t }),
        signal: ac.signal,
      });
      const data = (await res.json().catch(() => null)) as
        | (ContentResult & { error?: unknown })
        | { error?: unknown; details?: unknown }
        | null;

      if (!res.ok) {
        const msg = getErrorMessage(data) ?? '生成失败。';
        throw new Error(msg);
      }

      if (!isContentResult(data)) throw new Error('生成结果格式异常，请重试。');

      setResult(data);
      setPhase('done');
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return;
      const msg = e instanceof Error ? e.message : '生成失败，请稍后再试。';
      setError(msg);
      setPhase('error');
    }
  };

  const isScouting = phase === 'scouting';
  const isGenerating = phase === 'generating';

  return (
    <div className="min-h-screen bg-(--color-background) text-(--color-foreground)">
      <header className="mx-auto w-full max-w-5xl px-5 py-6">
        <div className="flex items-center justify-between">
          <div className="font-mono text-sm font-semibold tracking-wide text-(--color-gold)">
            SuperScout
          </div>
          <button
            type="button"
            onClick={onScout}
            disabled={!canScout}
            className="rounded-xl border border-(--color-gold-border) bg-black/40 px-4 py-2 text-sm text-(--color-gold) transition hover:bg-black/55 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isScouting ? '侦察中…' : '启动侦察'}
          </button>
        </div>

        {error ? (
          <div className="mt-4 rounded-xl border border-(--color-gold-border) bg-black/35 px-4 py-3 text-sm text-white/80">
            {error}
          </div>
        ) : null}
      </header>

      <main className="mx-auto w-full max-w-5xl px-5 pb-16">
        <MonetizationLoopPanel />
        <div className="grid gap-4 md:grid-cols-2">
          <Workbench
            selectedTitle={selectedTitle}
            isLoading={isScouting || isGenerating}
            onSelectTitle={(t) => void onSelectTitle(t)}
            scoutNonce={scoutNonce}
            onTitlesLoaded={() => setPhase('ready')}
            onError={(msg) => {
              setError(msg);
              setPhase('error');
            }}
          />
          <ResultPanel
            selectedTitle={selectedTitle}
            result={result}
            isLoading={isGenerating}
          />
        </div>
      </main>
    </div>
  );
}

