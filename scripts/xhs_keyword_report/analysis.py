"""标题关键词与评论区词频分析。"""

from __future__ import annotations

import re
from collections import Counter

import jieba
import jieba.analyse
from pathlib import Path

from intent_patterns import LINK_OR_BUY_INTENT

_ud = Path(__file__).resolve().parent / "userdict.txt"
if _ud.is_file():
    jieba.load_userdict(str(_ud))
from models import Note


def title_keywords(note: Note, top_k: int = 8) -> list[str]:
    """基于 jieba TF-IDF 从标题抽取关键词（过滤纯数字与单字）。"""
    title = (note.title or "").strip()
    if not title:
        return []
    tags = jieba.analyse.extract_tags(title, topK=top_k, withWeight=False)
    out: list[str] = []
    for t in tags:
        if len(t) < 2:
            continue
        if re.fullmatch(r"\d+", t):
            continue
        out.append(t)
    return out[:top_k]


def comment_top_phrases(notes: list[Note], top_n: int = 30) -> list[tuple[str, int]]:
    """全量评论分词后高频词（可观察「哪里买」等是否突出）。"""
    counter: Counter[str] = Counter()
    for n in notes:
        for c in n.comments:
            text = (c.text or "").strip()
            if not text:
                continue
            for w in jieba.cut(text):
                w = w.strip()
                if len(w) < 2:
                    continue
                if re.fullmatch(r"[\d\s]+", w):
                    continue
                counter[w] += 1
    return counter.most_common(top_n)


def link_intent_comment_count(note: Note) -> int:
    """单条笔记下命中购买/求链意图的评论条数。"""
    n = 0
    for c in note.comments:
        if LINK_OR_BUY_INTENT.search(c.text or ""):
            n += 1
    return n


def link_intent_ratio(note: Note) -> float:
    """询问链接（及同类意图）评论占比。"""
    total = len(note.comments)
    if total == 0:
        return 0.0
    return link_intent_comment_count(note) / total
