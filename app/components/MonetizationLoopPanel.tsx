'use client';

import { useCallback, useMemo, useState } from 'react';
import {
  XHS_REPORT_MONETIZATION_PRESETS,
  type XhsMonetizationPreset,
} from '@/app/data/xhsReportMonetizationPresets';

function classNames(...xs: Array<string | false | null | undefined>) {
  return xs.filter(Boolean).join(' ');
}

export function MonetizationLoopPanel() {
  const [selected, setSelected] = useState<XhsMonetizationPreset | null>(null);
  const [phase, setPhase] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [err, setErr] = useState<string | null>(null);

  const busy = phase === 'loading';

  const select = useCallback((p: XhsMonetizationPreset) => {
    setSelected(p);
    setImageUrls([]);
    setErr(null);
    setPhase('idle');
  }, []);

  const renderImage = useMemo(() => {
    if (imageUrls.length === 0) return null;
    return (
      <div className="mt-4 space-y-3">
        <div className="text-xs font-semibold text-(--color-gold)">通义万相出片</div>
        <div className="grid gap-3">
          {imageUrls.map((u) => (
            <a
              key={u}
              href={u}
              target="_blank"
              rel="noreferrer"
              className="block overflow-hidden rounded-xl border border-(--color-gold-border) bg-black/50"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={u}
                alt="通义万相生成"
                className="w-full object-cover"
              />
            </a>
          ))}
        </div>
        <p className="text-[11px] text-white/40">
          链接有效期约 24 小时，请及时右键保存或在新标签打开下载。
        </p>
      </div>
    );
  }, [imageUrls]);

  const generateImage = useCallback(async () => {
    if (!selected || busy) return;
    setErr(null);
    setImageUrls([]);
    setPhase('loading');
    try {
      const res = await fetch('/api/wanxiang', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ presetId: selected.id }),
      });
      const data = (await res.json().catch(() => null)) as
        | { imageUrls?: unknown; error?: unknown; message?: unknown; details?: unknown }
        | null;
      if (!res.ok) {
        const msg =
          typeof data?.message === 'string'
            ? data.message
            : typeof data?.error === 'string'
              ? data.error
              : '出片失败，请重试。';
        const details = typeof data?.details === 'string' ? data.details : '';
        throw new Error(details ? `${msg}\n${details}` : msg);
      }
      const urls = Array.isArray(data?.imageUrls)
        ? data!.imageUrls!.filter((x): x is string => typeof x === 'string' && x.length > 0)
        : [];
      if (urls.length === 0) throw new Error('未返回图片地址。');
      setImageUrls(urls);
      setPhase('done');
    } catch (e) {
      setErr(e instanceof Error ? e.message : '出片失败。');
      setPhase('error');
    }
  }, [selected, busy]);

  return (
    <section className="mb-8 rounded-2xl border border-(--color-gold-border) bg-black/35 p-4 md:p-5">
      <div className="mb-4 flex flex-col gap-1 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="font-mono text-xs tracking-[0.25em] text-(--color-gold)/80">MONETIZATION</p>
          <h2 className="mt-1 text-lg font-semibold text-white">内容变现闭环 · 报告命中 6 案</h2>
          <p className="mt-1 text-xs text-white/50">
            源自 <span className="text-white/70">scripts/xhs_keyword_report/report.md</span>{' '}
            筛选命中笔记；独居 / 租房美学洗稿全案，一键调用通义万相出片。
          </p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <div className="mb-2 text-xs font-semibold text-white/70">选题卡片</div>
          <div className="grid max-h-[min(52vh,520px)] gap-2 overflow-y-auto pr-1">
            {XHS_REPORT_MONETIZATION_PRESETS.map((p) => {
              const active = selected?.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => select(p)}
                  className={classNames(
                    'w-full rounded-xl border px-3 py-2.5 text-left text-sm transition',
                    'bg-black/30 hover:bg-black/45',
                    active
                      ? 'border-(--color-gold) text-white'
                      : 'border-(--color-gold-border) text-white/80',
                  )}
                >
                  <span className="text-[10px] uppercase tracking-wider text-(--color-gold)/90">
                    {p.channel}
                  </span>
                  <div className="mt-0.5 line-clamp-2 font-medium">{p.viralTitle}</div>
                  <div className="mt-1 text-[10px] text-white/40">笔记 {p.reportNoteId}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-7">
          {!selected ? (
            <div className="flex min-h-[200px] items-center justify-center rounded-xl border border-(--color-gold-border) bg-black/30 px-4 text-center text-sm text-white/55">
              请从左侧选择一条全案查看文案、分镜与出片。
            </div>
          ) : (
            <div className="rounded-xl border border-(--color-gold-border) bg-black/30 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-[10px] font-semibold text-(--color-gold)">爆款标题</div>
                  <h3 className="mt-1 text-base font-semibold leading-snug text-white">
                    {selected.viralTitle}
                  </h3>
                  <p className="mt-1 text-xs text-white/45">
                    原题参考：{selected.originalTitle}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void generateImage()}
                  className="shrink-0 rounded-xl border border-(--color-gold) bg-(--color-gold)/15 px-4 py-2.5 text-sm font-medium text-(--color-gold) transition hover:bg-(--color-gold)/25 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {busy ? '通义万相生成中…' : '一键出片'}
                </button>
              </div>

              <div className="mt-5 h-px bg-white/10" />
              <div className="mt-4">
                <div className="text-xs font-semibold text-(--color-gold)">种草文案</div>
                <pre className="mt-2 whitespace-pre-wrap text-sm leading-7 text-white/88">
                  {selected.grassCopy}
                </pre>
              </div>

              <div className="mt-5 h-px bg-white/10" />
              <div className="mt-4">
                <div className="text-xs font-semibold text-(--color-gold)">分镜脚本</div>
                <pre className="mt-2 whitespace-pre-wrap text-sm leading-7 text-white/88">
                  {selected.storyboard}
                </pre>
              </div>

              <div className="mt-5 h-px bg-white/10" />
              <div className="mt-4">
                <div className="text-xs font-semibold text-(--color-gold)">通义万相 · 生图 Prompt</div>
                <pre className="mt-2 whitespace-pre-wrap text-xs leading-6 text-white/70">
                  {selected.wanxiangPrompt}
                </pre>
                {selected.wanxiangNegativePrompt ? (
                  <>
                    <div className="mt-3 text-xs font-semibold text-white/50">反向提示词</div>
                    <pre className="mt-1 whitespace-pre-wrap text-xs leading-6 text-white/55">
                      {selected.wanxiangNegativePrompt}
                    </pre>
                  </>
                ) : null}
              </div>

              {err ? (
                <div className="mt-4 rounded-xl border border-red-500/30 bg-red-950/25 px-3 py-2 text-sm text-red-100/90">
                  {err}
                </div>
              ) : null}

              {busy ? (
                <div className="mt-6 flex items-center gap-3 text-sm text-white/65">
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/20 border-t-(--color-gold)" />
                  已提交异步任务，正在轮询结果（可能需要数十秒）…
                </div>
              ) : null}

              {renderImage}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
