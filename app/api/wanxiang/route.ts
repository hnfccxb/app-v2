import { NextResponse } from 'next/server';
import { XHS_REPORT_MONETIZATION_PRESETS } from '@/app/data/xhsReportMonetizationPresets';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const CREATE_URL =
  'https://dashscope.aliyuncs.com/api/v1/services/aigc/text2image/image-synthesis';
const taskUrl = (taskId: string) =>
  `https://dashscope.aliyuncs.com/api/v1/tasks/${encodeURIComponent(taskId)}`;

/** 通义万相 v1（旧版，部分账号可能无权限） */
const MODEL_V1 = 'wanx-v1';
/** 通义万相 2.1 极速版（用户所称 wanx-v2.1 的官方 model id） */
const MODEL_V21 = 'wanx2.1-t2i-turbo';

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

type CreateResult =
  | { ok: true; taskId: string; model: string; raw: string }
  | { ok: false; status: number; body: TaskBody; raw: string; model: string };

function buildCreatePayload(
  model: string,
  input: { prompt: string; negative_prompt?: string },
) {
  const parameters: Record<string, string | number | boolean> = {
    size: '720*1280',
    n: 1,
  };
  if (model === MODEL_V1) {
    parameters.style = '<auto>';
  } else {
    parameters.prompt_extend = false;
  }
  return { model, input, parameters };
}

function isWanxV1PermissionError(status: number, body: TaskBody, raw: string): boolean {
  if (status === 403 || status === 404) return true;

  const code = `${body.code ?? body.output?.code ?? ''}`.toLowerCase();
  const msg = `${body.message ?? body.output?.message ?? raw}`.toLowerCase();

  const permissionCodes = [
    'accessdenied',
    'nopermission',
    'forbidden',
    'modelnotfound',
    'modelaccessdenied',
    'invalidmodel',
    'modelnotauthorized',
  ];
  if (permissionCodes.some((c) => code.includes(c))) return true;

  const permissionHints = [
    'permission',
    'not authorized',
    'no permission',
    '无权',
    '权限',
    '未开通',
    'not available',
    'does not have access',
    'model access',
    'wanx-v1',
    'wanx_v1',
  ];
  return permissionHints.some((h) => msg.includes(h));
}

async function createImageTask(
  apiKey: string,
  model: string,
  input: { prompt: string; negative_prompt?: string },
): Promise<CreateResult> {
  console.log('Using Key:', process.env.DASHSCOPE_API_KEY?.substring(0, 5));
  console.log('[wanxiang] create task', { model, promptLen: input.prompt.length });

  const createRes = await fetch(CREATE_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
      'X-DashScope-Async': 'enable',
    },
    body: JSON.stringify(buildCreatePayload(model, input)),
  });

  const raw = await createRes.text();
  let body: TaskBody;
  try {
    body = JSON.parse(raw) as TaskBody;
  } catch {
    return {
      ok: false,
      status: createRes.status || 502,
      body: { message: '响应非 JSON' },
      raw,
      model,
    };
  }

  if (!createRes.ok) {
    return { ok: false, status: createRes.status, body, raw, model };
  }

  const taskId = body.output?.task_id;
  if (!taskId) {
    return {
      ok: false,
      status: 502,
      body: { message: '未返回 task_id', code: body.code },
      raw,
      model,
    };
  }

  return { ok: true, taskId, model, raw };
}

async function pollTaskUntilDone(
  apiKey: string,
  taskId: string,
): Promise<
  | { ok: true; imageUrls: string[] }
  | { ok: false; error: string; code?: string; details?: string }
> {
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
        return {
          ok: false,
          error: '任务成功但未返回图片 URL。',
          details: pollText.slice(0, 2000),
        };
      }
      return { ok: true, imageUrls: urls };
    }
    if (status === 'FAILED' || status === 'CANCELED' || status === 'UNKNOWN') {
      return {
        ok: false,
        error: pollJson.output?.message ?? '文生图任务失败。',
        code: pollJson.output?.code,
        details: pollText.slice(0, 2000),
      };
    }
  }

  return { ok: false, error: '等待通义万相结果超时，请稍后重试。' };
}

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

    let usedModel = MODEL_V1;
    let create = await createImageTask(apiKey, MODEL_V1, input);

    if (
      !create.ok &&
      create.model === MODEL_V1 &&
      isWanxV1PermissionError(create.status, create.body, create.raw)
    ) {
      console.warn(
        '[wanxiang] wanx-v1 无权限或不可用，自动切换至',
        MODEL_V21,
        create.body.message ?? create.body.code,
      );
      usedModel = MODEL_V21;
      create = await createImageTask(apiKey, MODEL_V21, input);
    }

    if (!create.ok) {
      const errMsg =
        create.body.message ?? create.body.output?.message ?? '创建文生图任务失败。';
      return NextResponse.json(
        {
          error: errMsg,
          message: errMsg,
          code: create.body.code ?? create.body.output?.code,
          model: create.model,
          details: create.raw.slice(0, 2000),
        },
        { status: create.status >= 400 && create.status < 600 ? create.status : 502 },
      );
    }

    const poll = await pollTaskUntilDone(apiKey, create.taskId);
    if (!poll.ok) {
      return NextResponse.json(
        {
          error: poll.error,
          message: poll.error,
          code: poll.code,
          taskId: create.taskId,
          model: usedModel,
          details: poll.details,
        },
        { status: poll.error.includes('超时') ? 504 : 502 },
      );
    }

    return NextResponse.json({
      taskId: create.taskId,
      model: usedModel,
      imageUrls: poll.imageUrls,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const details =
      err instanceof Error
        ? (err.stack ?? err.message)
        : typeof err === 'object' && err !== null
          ? JSON.stringify(err)
          : String(err);

    console.error('[wanxiang] unhandled error:', message, details);

    return NextResponse.json(
      {
        error: message,
        message,
        details,
      },
      { status: 500 },
    );
  }
}
