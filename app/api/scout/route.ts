import { NextResponse } from 'next/server';
import fs from 'node:fs/promises';
import path from 'node:path';
import * as XLSX from 'xlsx';

export const dynamic = 'force-dynamic';

const HOT_LIST_XLSX = path.join('data', '今日爆款清单_最新.xlsx');

function toText(v: unknown) {
  if (typeof v === 'string') return v.trim();
  if (typeof v === 'number') return String(v);
  return '';
}

async function readTitlesFromExcel() {
  const filePath = path.join(process.cwd(), HOT_LIST_XLSX);
  const buf = await fs.readFile(filePath);
  const wb = XLSX.read(buf, { type: 'buffer' });
  const firstSheet = wb.SheetNames[0];
  if (!firstSheet) {
    return { ok: false as const, status: 400, error: 'Excel has no sheets.' };
  }

  const sheet = wb.Sheets[firstSheet];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
  });

  const titles: string[] = [];
  for (const row of rows) {
    const title = toText(row['标题'] ?? row['title'] ?? row['Title']);
    if (title) titles.push(title);
  }

  if (titles.length === 0) {
    return {
      ok: false as const,
      status: 400,
      error: 'No titles found. Expect a column named “标题”.',
    };
  }

  const uniq = Array.from(new Set(titles)).slice(0, 60);
  return { ok: true as const, titles: uniq };
}

export async function GET() {
  try {
    const r = await readTitlesFromExcel();
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
    return NextResponse.json({ titles: r.titles });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json(
      {
        error:
          message.includes('ENOENT') || message.includes('no such file')
            ? `找不到《${HOT_LIST_XLSX}》。请先运行 scripts/scout.py 生成它。`
            : message,
      },
      { status: 500 },
    );
  }
}

// 兼容旧前端：保留 POST，但实际走同一套读取逻辑
export async function POST() {
  return GET();
}

