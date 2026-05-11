import { NextResponse } from 'next/server';
import { XHS_REPORT_MONETIZATION_PRESETS } from '@/app/data/xhsReportMonetizationPresets';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const CREATE_URL =
  'https://dashscope.aliyuncs.com/api/v1/services/aigc/text2image/image-synthesis';
const taskUrl = (taskId: string) =>
  `https://dashscope.aliyuncs.com/api/v1/tasks/${encodeURIComponent(taskId)}`;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

type TaskBody = {
  output?: {
    task_id?: string;
    task_status?: string;
    results?: Array<{ url?: string }>;
    message?: string;
    code?: string;
  };
  message?: string;
  code?: string;
};

export async function POST(req: Request) {
  try {
    const apiKey = process.env.DASHSCOPE_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json(
        { error: '请配置环境变量 DASHSCOPE_API_KEY（阿里云百炼北京地域 API Key）。' },
        { status: 500 },
      );
    }

    const body = (await req.json().catch(() => null)) as
      | { presetId?: unknown; prompt?: unknown; negativePrompt?: unknown }
      | null;

    const presetId = typeof body?.presetId === 'string' ? body.presetId.trim() : '';
    const customPrompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
    const customNeg =
      typeof body?.negativePrompt === 'string' ? body.negativePrompt.trim() : '';

    let prompt = customPrompt;
    let negativePrompt = customNeg;

    if (presetId) {
      const preset = XHS_REPORT_MONETIZATION_PRESETS.find((p) => p.id === presetId);
      if (!preset) {
        return NextResponse.json({ error: '未知的 presetId。' }, { status: 400 });
      }
      prompt = preset.wanxiangPrompt;
      negativePrompt = preset.wanxiangNegativePrompt ?? customNeg;
    }

    if (!prompt) {
      return NextResponse.json(
        { error: '需要提供 presetId 或 prompt。' },
        { status: 400 },
      );
    }

    const input: { prompt: string; negative_prompt?: string } = { prompt };
    if (negativePrompt) input.negative_prompt = negativePrompt;

    const createRes = await fetch(CREATE_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
        'X-DashScope-Async': 'enable',
      },
      body: JSON.stringify({
        model: 'wanx-v1',
        input,
        parameters: {
          style: '<auto>',
          size: '720*1280',
          n: 1,
        },
      }),
    });

    const createText = await createRes.text();
    let createJson: TaskBody;
    try {
      createJson = JSON.parse(createText) as TaskBody;
    } catch {
      return NextResponse.json(
        { error: '创建文生图任务失败：响应非 JSON。', details: createText.slice(0, 800) },
        { status: 502 },
      );
    }

    if (!createRes.ok) {
      return NextResponse.json(
        {
          error: createJson?.message ?? '创建文生图任务失败。',
          code: createJson?.code,
          details: createText.slice(0, 2000),
        },
        { status: 502 },
      );
    }

    const taskId = createJson?.output?.task_id;
    if (!taskId) {
      return NextResponse.json(
        { error: '未返回 task_id。', details: createText.slice(0, 2000) },
        { status: 502 },
      );
    }

    const deadline = Date.now() + 110_000;
    while (Date.now() < deadline) {
      await sleep(1600);
      const poll = await fetch(taskUrl(taskId), {
        headers: { Authorization: `Bearer ${apiKey}` },
      });
      const pollText = await poll.text();
      let pollJson: TaskBody;
      try {
        pollJson = JSON.parse(pollText) as TaskBody;
      } catch {
        continue;
      }

      const status = pollJson?.output?.task_status;
      if (status === 'SUCCEEDED') {
        const urls = (pollJson.output?.results ?? [])
          .map((r) => (typeof r?.url === 'string' ? r.url : ''))
          .filter(Boolean);
        if (urls.length === 0) {
          return NextResponse.json(
            { error: '任务成功但未返回图片 URL。', details: pollText.slice(0, 2000) },
            { status: 502 },
          );
        }
        return NextResponse.json({ taskId, imageUrls: urls });
      }
      if (status === 'FAILED' || status === 'CANCELED' || status === 'UNKNOWN') {
        return NextResponse.json(
          {
            error: pollJson.output?.message ?? '文生图任务失败。',
            code: pollJson.output?.code,
            taskId,
            details: pollText.slice(0, 2000),
          },
          { status: 502 },
        );
      }
    }

    return NextResponse.json(
      { error: '等待通义万相结果超时，请稍后重试。', taskId },
      { status: 504 },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
