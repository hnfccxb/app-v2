"""Markdown 报表生成。"""

from __future__ import annotations

from datetime import datetime, timezone

from analysis import comment_top_phrases, link_intent_comment_count, link_intent_ratio, title_keywords
from models import Note


def build_markdown(
    *,
    keywords: list[str],
    all_notes: list[Note],
    filtered: list[Note],
    comment_phrase_top: list[tuple[str, int]],
) -> str:
    now = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    lines: list[str] = [
        "# 小红书关键词笔记分析报表",
        "",
        f"- 生成时间：{now}",
        f"- 关键词：{', '.join(keywords)}",
        f"- 抓取笔记总数：{len(all_notes)}",
        f"- 筛选条件：点赞 > 1000 且「求链/购买意向」评论占比 > 10%",
        f"- 符合条件笔记数：{len(filtered)}",
        "",
        "## 评论区高频词（全量样本）",
        "",
        "| 词 | 频次 |",
        "|---|---:|",
    ]
    for w, c in comment_phrase_top:
        lines.append(f"| {w} | {c} |")
    lines.extend(["", "## 筛选后笔记明细", ""])

    if not filtered:
        lines.append("_无符合筛选条件的笔记。_")
        return "\n".join(lines)

    for n in filtered:
        ratio = link_intent_ratio(n)
        hits = link_intent_comment_count(n)
        tkw = title_keywords(n)
        lines.extend(
            [
                f"### [{n.keyword}] {n.title or '(无标题)'}",
                "",
                f"- 笔记 ID：`{n.note_id}`",
                f"- 点赞：{n.likes}",
                f"- 评论数：{len(n.comments)}",
                f"- 求链/购买意向评论：{hits}（占比 {ratio:.1%}）",
                f"- 标题关键词：{', '.join(tkw) if tkw else '—'}",
                "",
            ]
        )

    return "\n".join(lines)
