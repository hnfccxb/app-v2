import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const SYSTEM_PROMPT = `你是顶级小红书爆款内容导演 + 短视频编导 + 视觉提示词工程师。
你会把一个“爆款标题”加工为可直接开拍的 15 秒短视频脚本、小红书文案，以及可用于生成“种草图”的 AI 绘图提示词。

输出必须严格为 JSON，且只能包含以下字段：
{
  "xhs_copy": string,            // 小红书文案（有呼吸感，可含 emoji，包含 3 个痛点 + 对应解决方案 + 结尾互动引导）
  "video_script": string,        // 15 秒黄金脚本：0-3s 钩子，3-12s 展示，12-15s 引导点赞收藏
  "seed_image_prompt": string    // 1 组高质量“种草图”提示词（真实生活气息、温馨、可拍摄感，含光线、镜头、质感、构图）
}

不要输出 Markdown，不要输出多余字段，不要包含代码块标记。`;

function safeJsonParse<T>(s: string): { ok: true; value: T } | { ok: false; error: string } {
  try {
    return { ok: true, value: JSON.parse(s) as T };
  } catch {
    // 兜底：尝试截取第一个 JSON 对象
    const m = s.match(/\{[\s\S]*\}/);
    if (!m) return { ok: false, error: 'Model did not return JSON.' };
    try {
      return { ok: true, value: JSON.parse(m[0]) as T };
    } catch {
      return { ok: false, error: 'Failed to parse JSON.' };
    }
  }
}

export async function POST(req: Request) {
  try {
    const apiKey = process.env.DEEPSEEK_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: 'Missing DEEPSEEK_API_KEY in environment.' },
        { status: 500 },
      );
    }

    const body = (await req.json().catch(() => null)) as { title?: unknown } | null;
    const title = typeof body?.title === 'string' ? body.title.trim() : '';
    if (!title) {
      return NextResponse.json({ error: 'title is required.' }, { status: 400 });
    }

    const res = await fetch('https://api.deepseek.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: `爆款标题：${title}` },
        ],
        temperature: 0.65,
      }),
    });

    const text = await res.text();
    if (!res.ok) {
      return NextResponse.json(
        {
          error: 'DeepSeek API request failed.',
          status: res.status,
          details: text.slice(0, 2000),
        },
        { status: 502 },
      );
    }

    const data = JSON.parse(text) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data?.choices?.[0]?.message?.content?.trim() ?? '';
    if (!content) {
      return NextResponse.json({ error: 'Empty response from DeepSeek.' }, { status: 502 });
    }

    const parsed = safeJsonParse<{
      xhs_copy: string;
      video_script: string;
      seed_image_prompt: string;
    }>(content);

    if (!parsed.ok) {
      return NextResponse.json(
        { error: parsed.error, details: content.slice(0, 2000) },
        { status: 502 },
      );
    }

    const out = parsed.value;
    if (
      typeof out?.xhs_copy !== 'string' ||
      typeof out?.video_script !== 'string' ||
      typeof out?.seed_image_prompt !== 'string'
    ) {
      return NextResponse.json(
        { error: 'Invalid JSON shape from model.', details: content.slice(0, 2000) },
        { status: 502 },
      );
    }

    return NextResponse.json({
      title,
      xhs_copy: out.xhs_copy.trim(),
      video_script: out.video_script.trim(),
      seed_image_prompt: out.seed_image_prompt.trim(),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

