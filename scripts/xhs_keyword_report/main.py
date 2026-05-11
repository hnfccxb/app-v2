"""
关键词笔记抓取 → 词频分析 → 筛选 → Markdown 报表。

用法：
  cd scripts/xhs_keyword_report
  pip install -r requirements.txt
  python main.py --mock -o report.md

对接真实 API（需已获授权的服务地址与密钥）：
  复制 .env.example 为 .env 并填写变量后：
  python main.py -o report.md

说明：小红书平台无面向公众的免费「关键词搜索」开放接口；
本脚本通过可配置 HTTP 层对接您合同内的数据服务，字段映射在 client.map_item_to_note。
"""

from __future__ import annotations

import argparse
import asyncio
import logging
import os
from pathlib import Path

from dotenv import load_dotenv

logging.getLogger("jieba").setLevel(logging.WARNING)

from analysis import comment_top_phrases, link_intent_ratio
from client import XhsKeywordClient
from mock_data import mock_notes_for_keywords
from models import Note
from report import build_markdown

DEFAULT_KEYWORDS = ["独居好物", "出租屋改造"]


async def fetch_all_for_keyword(
    client: XhsKeywordClient,
    keyword: str,
    *,
    max_pages: int,
    page_size: int,
) -> list[Note]:
    notes: list[Note] = []
    cursor: str | None = None
    for _ in range(max_pages):
        page = await client.search_keyword(keyword, page_size=page_size, cursor=cursor)
        notes.extend(page.notes)
        if not page.cursor:
            break
        cursor = page.cursor
    return notes


def filter_notes(notes: list[Note]) -> list[Note]:
    out: list[Note] = []
    for n in notes:
        if n.likes <= 1000:
            continue
        if link_intent_ratio(n) <= 0.10:
            continue
        out.append(n)
    return out


def main() -> None:
    load_dotenv(Path(__file__).resolve().parent / ".env")

    p = argparse.ArgumentParser(description="小红书关键词笔记分析与 Markdown 报表")
    p.add_argument("--mock", action="store_true", help="使用内置演示数据，不请求网络")
    p.add_argument("-o", "--output", default="report.md", help="Markdown 输出路径")
    p.add_argument("--max-pages", type=int, default=5, help="每个关键词最大翻页数（API 模式）")
    p.add_argument("--page-size", type=int, default=20, help="每页条数（API 模式）")
    p.add_argument(
        "keywords",
        nargs="*",
        default=DEFAULT_KEYWORDS,
        help="关键词列表，默认：独居好物 出租屋改造",
    )
    args = p.parse_args()

    keywords = [k.strip() for k in args.keywords if k and str(k).strip()]
    if not keywords:
        keywords = list(DEFAULT_KEYWORDS)

    if args.mock:
        all_notes = mock_notes_for_keywords(keywords)
    else:
        client = XhsKeywordClient()
        if not client.is_configured():
            raise SystemExit(
                "未配置 API：请设置 XHS_API_BASE、XHS_API_KEY，或使用 --mock。\n"
                "可参考同目录 .env.example。"
            )

        async def run_fetch() -> list[Note]:
            acc: list[Note] = []
            for kw in keywords:
                acc.extend(
                    await fetch_all_for_keyword(
                        client,
                        kw,
                        max_pages=args.max_pages,
                        page_size=args.page_size,
                    )
                )
            return acc

        all_notes = asyncio.run(run_fetch())

    filtered = filter_notes(all_notes)
    top_phrases = comment_top_phrases(all_notes, top_n=40)
    md = build_markdown(
        keywords=keywords,
        all_notes=all_notes,
        filtered=filtered,
        comment_phrase_top=top_phrases,
    )

    out_path = Path(args.output).resolve()
    out_path.write_text(md, encoding="utf-8")
    print(f"已写入：{out_path}")
    print(f"筛选命中：{len(filtered)} / {len(all_notes)}")


if __name__ == "__main__":
    main()
