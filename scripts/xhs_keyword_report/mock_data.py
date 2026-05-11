"""演示用合成数据：不请求外网即可跑通分析与报表。"""

from __future__ import annotations

from models import Comment, Note


def mock_notes_for_keywords(keywords: list[str]) -> list[Note]:
    """为每个关键词生成若干条示例笔记。"""
    out: list[Note] = []
    templates: list[tuple[str, int, list[str]]] = [
        (
            "独居好物｜小户型收纳神器分享",
            3200,
            [
                "求链接！",
                "太好用了",
                "哪里买",
                "蹲链接",
                "已收藏",
            ],
        ),
        (
            "出租屋改造前后对比",
            800,
            [
                "好看",
                "多少钱",
            ],
        ),
        (
            "一人居桌面布置",
            1500,
            [
                "有链接吗",
                "什么牌子",
                "赞",
                "同款有吗",
            ],
        ),
        (
            "租房党平价好物清单",
            2100,
            [
                "求链接",
                "求链接",
                "淘宝有吗",
                "不错",
                "指路",
                "蹲",
                "蹲",
                "蹲",
            ],
        ),
        (
            "独居厨房小电锅测评",
            450,
            ["好用"],
        ),
    ]

    for kw in keywords:
        for i, (title, likes, ctexts) in enumerate(templates):
            nid = f"mock-{kw}-{i}"
            comments = [Comment(text=t) for t in ctexts]
            out.append(Note(note_id=nid, keyword=kw, title=title, likes=likes, comments=comments))
    return out
