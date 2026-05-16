import { NextResponse } from 'next/server';
import { XHS_REPORT_MONETIZATION_PRESETS } from '@/app/data/xhsReportMonetizationPresets';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const IMAGE_SYNTHESIS_URL =
  'https://dashscope.aliyuncs.com/api/v1/services/aigc/text2image/image-synthesis';

const taskStatusUrl = (taskId: string) =>
  `https://dashscope.aliyuncs.com/api/v1/tasks/${encodeURIComponent(taskId)}`;

/** 发给万相前自动加在正向提示词前的增强前缀 */
const PROMPT_PREFIX = '(High quality, realistic, xiaohongshu style)';

const MODEL_PRIMARY = 'wanx-v1';
/** DashScope 文档中的 2.1 系列常以 wanx2.x 命名；若你控制台开通的是其它 id，请改此处 */
const MODEL_FALLBACK = 'wanx-v2.1';

const POLL_INTERVAL_MS = 1500;
const POLL_DEADLINE_MS = 110_000;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

type DashScopeTaskJson = {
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

function buildSynthesisBody(
  model: string,
  input: { prompt: string; negative_prompt?: string },
): Record<string, unknown> {
  const parameters: Record<string, string | number | boolean> = {
    size: '720*1280',
    n: 1,
  };
  if (model === MODEL_PRIMARY) {
    parameters.style = '<auto>';
  } else {
    parameters.prompt_extend = false;
  }
  return { model, input, parameters };
}

function parseDashScopeJson(text: string): DashScopeTaskJson | null {
  try {
    return JSON.parse(text) as DashScopeTaskJson;
  } catch {
    return null;
  }
}

async function createAsyncTask(
  apiKey: string,
  model: string,
  input: { prompt: string; negative_prompt?: string },
): Promise<
  | { ok: true; taskId: string; raw: string }
  | { ok: false; httpStatus: number; message: string; code?: string; raw: string }
> {
  const res = await fetch(IMAGE_SYNTHESIS_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
      'X-DashScope-Async': 'enable',
    },
    body: JSON.stringify(buildSynthesisBody(model, input)),
  });

  const raw = await res.text();
  const json = parseDashScopeJson(raw);

  if (!json) {
    return {
      ok: false,
      httpStatus: res.status || 502,
      message: 'DashScope 返回非 JSON，无法创建任务。',
      raw,
    };
  }

  if (!res.ok) {
    const msg =
      json.message ??
      json.output?.message ??
      `创建任务失败（HTTP ${res.status}）。`;
    return {
      ok: false,
      httpStatus: res.status,
      message: msg,
      code: json.code ?? json.output?.code,
      raw,
    };
  }

  const taskId = json.output?.task_id;
  if (!taskId) {
    return {
      ok: false,
      httpStatus: 502,
      message: '创建任务成功但未返回 task_id。',
      code: json.code,
      raw,
    };
  }

  return { ok: true, taskId, raw };
}

async function pollUntilImageOrTimeout(
  apiKey: string,
  taskId: string,
): Promise<
  | { ok: true; imageUrls: string[] }
  | { ok: false; message: string; code?: string; raw?: string }
> {
  const deadline = Date.now() + POLL_DEADLINE_MS;

  while (Date.now() < deadline) {
    await sleep(POLL_INTERVAL_MS);

    const res = await fetch(taskStatusUrl(taskId), {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    const raw = await res.text();
    const json = parseDashScopeJson(raw);
    if (!json) continue;

    const status = json.output?.task_status;

    if (status === 'SUCCEEDED') {
      const urls = (json.output?.results ?? [])
        .map((r) => (typeof r?.url === 'string' ? r.url : ''))
        .filter(Boolean);
      if (urls.length === 0) {
        return {
          ok: false,
          message: '任务已完成但未返回图片 URL。',
          raw: raw.slice(0, 2000),
        };
      }
      return { ok: true, imageUrls: urls };
    }

    if (status === 'FAILED' || status === 'CANCELED' || status === 'UNKNOWN') {
      return {
        ok: false,
        message: json.output?.message ?? '文生图任务失败。',
        code: json.output?.code,
        raw: raw.slice(0, 2000),
      };
    }
  }

  return {
    ok: false,
    message: `等待任务结果超时（>${POLL_DEADLINE_MS / 1000}s），请稍后重试。`,
  };
}

function jsonError(
  message: string,
  status: number,
  extra?: Record<string, unknown>,
) {
  return NextResponse.json({ error: message, message, ...extra }, { status });
}

export async function POST(req: Request) {
  try {
    const apiKey = process.env.DASHSCOPE_API_KEY?.trim();
    if (!apiKey) {
      return jsonError(
        '环境变量 DASHSCOPE_API_KEY 未配置或为空，请在 .env.local 中设置阿里云百炼 API Key。',
        500,
      );
    }

    const body = (await req.json().catch(() => null)) as
      | { presetId?: unknown; prompt?: unknown; negativePrompt?: unknown }
      | null;

    const presetId = typeof body?.presetId === 'string' ? body.presetId.trim() : '';
    const customPrompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
    const customNeg =
      typeof body?.negativePrompt === 'string' ? body.negativePrompt.trim() : '';

    let userPrompt = customPrompt;
    let negativePrompt = customNeg;

    if (presetId) {
      const preset = XHS_REPORT_MONETIZATION_PRESETS.find((p) => p.id === presetId);
      if (!preset) {
        return jsonError('未知的 presetId。', 400);
      }
      userPrompt = preset.wanxiangPrompt;
      negativePrompt = preset.wanxiangNegativePrompt ?? customNeg;
    }

    if (!userPrompt) {
      return jsonError('需要提供 presetId 或 prompt。', 400);
    }

    const promptForModel = `${PROMPT_PREFIX} ${userPrompt}`;
    const input: { prompt: string; negative_prompt?: string } = {
      prompt: promptForModel,
    };
    if (negativePrompt) input.negative_prompt = negativePrompt;

    let create = await createAsyncTask(apiKey, MODEL_PRIMARY, input);
    let usedModel = MODEL_PRIMARY;

    if (!create.ok) {
      console.warn(
        `[wanxiang] ${MODEL_PRIMARY} 失败，切换 ${MODEL_FALLBACK}:`,
        create.message,
      );
      create = await createAsyncTask(apiKey, MODEL_FALLBACK, input);
      usedModel = MODEL_FALLBACK;
    }

    if (!create.ok) {
      return jsonError(create.message, create.httpStatus >= 400 ? create.httpStatus : 502, {
        code: create.code,
        model: usedModel,
        details: create.raw.slice(0, 2000),
      });
    }

    const polled = await pollUntilImageOrTimeout(apiKey, create.taskId);
    if (!polled.ok) {
      return jsonError(polled.message, polled.message.includes('超时') ? 504 : 502, {
        code: polled.code,
        taskId: create.taskId,
        model: usedModel,
        details: polled.raw,
      });
    }

    return NextResponse.json({
      taskId: create.taskId,
      model: usedModel,
      imageUrls: polled.imageUrls,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const details =
      err instanceof Error ? err.stack ?? err.message : JSON.stringify(err);

    console.error('[wanxiang]', message);

    return jsonError(message, 500, { details });
  }
}
