import React, { useEffect, useMemo, useRef, useState } from 'react';

function classNames(...xs: Array<string | false | null | undefined>) {
  return xs.filter(Boolean).join(' ');
}

export function Workbench(props: {
  selectedTitle: string | null;
  isLoading: boolean;
  onSelectTitle: (title: string) => void;
  scoutNonce?: number;
  onTitlesLoaded?: (titles: string[]) => void;
  onError?: (message: string) => void;
}) {
  const { selectedTitle, isLoading, onSelectTitle, scoutNonce, onTitlesLoaded, onError } = props;

  const [titles, setTitles] = useState<string[]>([]);
  const [isFetching, setIsFetching] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const busy = isLoading || isFetching;

  const countText = useMemo(() => {
    return titles.length;
  }, [titles.length]);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  useEffect(() => {
    const run = async () => {
      setLocalError(null);
      setIsFetching(true);
      abortRef.current?.abort();
      const ac = new AbortController();
      abortRef.current = ac;
      try {
        const res = await fetch('/api/scout', { method: 'GET', signal: ac.signal });
        const data = (await res.json().catch(() => null)) as
          | { titles?: unknown; error?: unknown }
          | null;

        if (!res.ok) {
          const msg = typeof data?.error === 'string' ? data.error : '侦察失败。';
          throw new Error(msg);
        }

        const ts = Array.isArray(data?.titles) ? data?.titles : [];
        const list = ts.filter((x): x is string => typeof x === 'string' && x.trim().length > 0);
        setTitles(list);
        onTitlesLoaded?.(list);
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return;
        const msg = e instanceof Error ? e.message : '侦察失败。';
        setLocalError(msg);
        onError?.(msg);
      } finally {
        setIsFetching(false);
      }
    };

    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scoutNonce]);

  return (
    <section className="rounded-2xl border border-(--color-gold-border) bg-black/40 p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="text-sm font-semibold text-(--color-foreground)">工作台</div>
        <div className="text-xs text-white/60">标题数：{countText}</div>
      </div>

      <div className="rounded-xl border border-(--color-gold-border) bg-black/30 p-3">
        {busy ? (
          <div className="flex items-center gap-3 text-sm text-white/70">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/20 border-t-(--color-gold)" />
            AI 侦察中…
          </div>
        ) : titles.length === 0 ? (
          <div className="text-sm text-white/60">
            暂无标题。请先点击「启动侦察」读取 Excel。
          </div>
        ) : (
          <div className="grid gap-2">
            {titles.map((t) => {
              const active = t === selectedTitle;
              return (
                <button
                  key={t}
                  type="button"
                  disabled={busy}
                  onClick={() => onSelectTitle(t)}
                  className={classNames(
                    'w-full rounded-xl border px-3 py-2 text-left text-sm transition',
                    'bg-black/30 hover:bg-black/45',
                    active
                      ? 'border-(--color-gold) text-white'
                      : 'border-(--color-gold-border) text-white/80',
                    busy && 'cursor-not-allowed opacity-70',
                  )}
                >
                  {t}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {localError ? (
        <div className="mt-3 rounded-xl border border-(--color-gold-border) bg-black/35 px-3 py-2 text-xs text-white/75">
          {localError}
        </div>
      ) : null}
    </section>
  );
}

