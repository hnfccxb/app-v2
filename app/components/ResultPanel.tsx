import React from 'react';

export type ContentResult = {
  title: string;
  xhs_copy: string;
  video_script: string;
  seed_image_prompt: string;
};

export function ResultPanel(props: {
  selectedTitle: string | null;
  result: ContentResult | null;
  isLoading: boolean;
}) {
  const { selectedTitle, result, isLoading } = props;

  return (
    <section className="rounded-2xl border border-(--color-gold-border) bg-black/40 p-4">
      <div className="mb-3">
        <div className="text-sm font-semibold text-(--color-foreground)">结果显示</div>
        <div className="mt-1 text-xs text-white/60">
          {selectedTitle ? `已选：${selectedTitle}` : '未选择标题'}
        </div>
      </div>

      <div className="rounded-xl border border-(--color-gold-border) bg-black/30 p-3">
        {isLoading ? (
          <div className="flex items-center gap-3 text-sm text-white/70">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/20 border-t-(--color-gold)" />
            AI 注入灵魂中…
          </div>
        ) : !result ? (
          <div className="text-sm text-white/60">
            点击左侧标题卡片后，这里会出现脚本/文案/提示词。
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <div className="text-xs font-semibold text-(--color-gold)">短视频脚本</div>
              <pre className="mt-2 whitespace-pre-wrap text-sm leading-7 text-white/90">
                {result.video_script}
              </pre>
            </div>
            <div className="h-px bg-white/10" />
            <div>
              <div className="text-xs font-semibold text-(--color-gold)">小红书文案</div>
              <pre className="mt-2 whitespace-pre-wrap text-sm leading-7 text-white/90">
                {result.xhs_copy}
              </pre>
            </div>
            <div className="h-px bg-white/10" />
            <div>
              <div className="text-xs font-semibold text-(--color-gold)">种草图提示词</div>
              <pre className="mt-2 whitespace-pre-wrap text-sm leading-7 text-white/90">
                {result.seed_image_prompt}
              </pre>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

