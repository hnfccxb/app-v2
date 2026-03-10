import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const SYSTEM_PROMPT =
  '你是一个顶级的商业战略顾问。请根据用户的身份或痛点，为他设计一个极具洞察力的 3 步非线性 AI 杠杆工作流。语气要冷酷、专业、直击要害。直接输出3个步骤，不要任何废话。';

export async function POST(req: Request) {
  try {
    const apiKey = process.env.DEEPSEEK_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: 'Missing DEEPSEEK_API_KEY in environment.' },
        { status: 500 },
      );
    }

    const body = (await req.json().catch(() => null)) as
      | { userInput?: unknown }
      | null;
    const userInput =
      typeof body?.userInput === 'string' ? body.userInput.trim() : '';

    if (!userInput) {
      return NextResponse.json(
        { error: 'userInput is required.' },
        { status: 400 },
      );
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
          { role: 'user', content: userInput },
        ],
        temperature: 0.4,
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
      return NextResponse.json(
        { error: 'Empty response from DeepSeek.' },
        { status: 502 },
      );
    }

    return NextResponse.json({ content });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
