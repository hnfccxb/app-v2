from __future__ import annotations

import argparse
import json
import re
from collections import Counter
from dataclasses import dataclass
from datetime import datetime
from typing import Any, Iterable, Literal, Sequence

import httpx
import jieba
import jieba.analyse
from pydantic import BaseModel, Field
from tenacity import retry, stop_after_attempt, wait_exponential_jitter


class Note(BaseModel):
    id: str
    title: str
    likes: int = Field(ge=0)
    url: str | None = None
    comments: list[str] = Field(default_factory=list)
    keyword: str | None = None  # 来源关键词（写入报表用）


class NotesResponse(BaseModel):
    notes: list[Note]


class NotesClient:
    def fetch_hot_notes(self, keyword: str) -> list[Note]:
        raise NotImplementedError


class MockClient(NotesClient):
    def fetch_hot_notes(self, keyword: str) -> list[Note]:
        # 用于演示：不同关键词返回不同样例
        samples: dict[str, list[dict[str, Any]]] = {
            "独居好物": [
                {
                    "id": "mock_1",
                    "title": "独居好物｜这 10 个收纳神器真的救命",
                    "likes": 12580,
                    "url": "https://example.com/note/mock_1",
                    "comments": [
                        "姐妹哪里买？",
                        "求链接求链接！",
                        "同款在哪里买呀",
                        "这个好用吗？",
                        "求购买方式",
                        "蹲一个链接",
                        "能发下链接吗谢谢",
                        "太实用了",
                        "求同款",
                        "在哪里买",
                    ],
                },
                {
                    "id": "mock_2",
                    "title": "独居必备小家电：静音风扇测评",
                    "likes": 980,
                    "url": "https://example.com/note/mock_2",
                    "comments": ["测评很详细", "谢谢分享", "噪音大吗？"],
                },
            ],
            "出租屋改造": [
                {
                    "id": "mock_3",
                    "title": "出租屋改造｜0 打孔也能做出氛围感卧室",
                    "likes": 24500,
                    "url": "https://example.com/note/mock_3",
                    "comments": [
                        "窗帘哪里买的呀",
                        "求清单+链接",
                        "灯串有链接吗",
                        "求同款链接谢谢",
                        "求店铺",
                        "多少钱",
                        "太会了",
                        "想要链接",
                        "求购买链接",
                        "求链接",
                    ],
                },
                {
                    "id": "mock_4",
                    "title": "出租屋改造避坑：别买这类墙贴",
                    "likes": 5400,
                    "url": "https://example.com/note/mock_4",
                    "comments": ["踩雷了", "长知识", "谢谢提醒", "在哪里买的墙贴？"],
                },
            ],
        }
        raw = samples.get(keyword, [])
        notes = [Note(**n, keyword=keyword) for n in raw]
        return notes


class HttpClient(NotesClient):
    def __init__(
        self,
        base_url: str,
        search_path: str,
        timeout_s: float = 20.0,
        headers: dict[str, str] | None = None,
        keyword_param: str = "keyword",
        limit_param: str = "limit",
        limit: int = 50,
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self.search_path = ("/" + search_path.lstrip("/")).rstrip("/")
        self.timeout_s = timeout_s
        self.headers = headers or {}
        self.keyword_param = keyword_param
        self.limit_param = limit_param
        self.limit = limit

    @retry(wait=wait_exponential_jitter(initial=0.5, max=6.0), stop=stop_after_attempt(3))
    def fetch_hot_notes(self, keyword: str) -> list[Note]:
        url = f"{self.base_url}{self.search_path}"
        params = {self.keyword_param: keyword, self.limit_param: self.limit}
        with httpx.Client(timeout=self.timeout_s, headers=self.headers) as client:
            resp = client.get(url, params=params)
            resp.raise_for_status()
            data = resp.json()
        parsed = NotesResponse.model_validate(data)
        for n in parsed.notes:
            n.keyword = keyword
        return parsed.notes


_CJK_WORD_RE = re.compile(r"[\u4e00-\u9fff]{2,}")


def extract_title_keywords(title: str, topk: int) -> list[str]:
    # jieba 需要初始化一次；实际运行中首次加载会稍慢
    if not title.strip():
        return []
    return list(jieba.analyse.extract_tags(title, topK=topk))


def tokenize_cn(text: str) -> list[str]:
    # 仅保留较“像词”的中文片段；避免把符号/单字当词
    return _CJK_WORD_RE.findall(text)


def top_comment_words(comments: Sequence[str], topk: int) -> list[tuple[str, int]]:
    counter: Counter[str] = Counter()
    for c in comments:
        for w in tokenize_cn(c):
            counter[w] += 1
    return counter.most_common(topk)


@dataclass(frozen=True)
class LinkAskStats:
    total_comments: int
    link_ask_comments: int

    @property
    def ratio(self) -> float:
        if self.total_comments <= 0:
            return 0.0
        return self.link_ask_comments / self.total_comments


def compute_link_ask_stats(comments: Sequence[str], link_phrases: Sequence[str]) -> LinkAskStats:
    total = len(comments)
    hit = 0
    lowered_phrases = [p.strip() for p in link_phrases if p.strip()]
    for c in comments:
        cc = c.strip()
        if not cc:
            continue
        if any(p in cc for p in lowered_phrases):
            hit += 1
    return LinkAskStats(total_comments=total, link_ask_comments=hit)


class NoteResult(BaseModel):
    keyword: str
    id: str
    title: str
    url: str | None
    likes: int
    title_keywords: list[str]
    link_ask_ratio: float
    link_ask_comments: int
    total_comments: int
    top_comment_words: list[tuple[str, int]]


def analyze_note(
    note: Note,
    *,
    topk_title_keywords: int,
    topk_comment_words: int,
    link_phrases: Sequence[str],
) -> NoteResult:
    tkw = extract_title_keywords(note.title, topk=topk_title_keywords)
    stats = compute_link_ask_stats(note.comments, link_phrases=link_phrases)
    topw = top_comment_words(note.comments, topk=topk_comment_words)
    return NoteResult(
        keyword=note.keyword or "",
        id=note.id,
        title=note.title,
        url=note.url,
        likes=note.likes,
        title_keywords=tkw,
        link_ask_ratio=stats.ratio,
        link_ask_comments=stats.link_ask_comments,
        total_comments=stats.total_comments,
        top_comment_words=topw,
    )


def to_markdown_report(
    results: list[NoteResult],
    *,
    keywords: Sequence[str],
    min_likes: int,
    min_link_ratio: float,
    generated_at: datetime,
    link_phrases: Sequence[str],
) -> str:
    lines: list[str] = []
    lines.append(f"# 热门笔记筛选报表")
    lines.append("")
    lines.append(f"- **关键词**：{', '.join(keywords)}")
    lines.append(f"- **筛选规则**：点赞量 > {min_likes} 且 询问链接比例 > {min_link_ratio:.0%}")
    lines.append(f"- **询问链接短语**：{', '.join([p for p in link_phrases if p.strip()])}")
    lines.append(f"- **生成时间**：{generated_at.strftime('%Y-%m-%d %H:%M:%S')}")
    lines.append("")

    if not results:
        lines.append("未命中任何符合条件的笔记。")
        lines.append("")
        return "\n".join(lines)

    # 汇总
    by_kw: Counter[str] = Counter(r.keyword for r in results)
    lines.append("## 命中概览")
    lines.append("")
    lines.append("| 关键词 | 命中笔记数 |")
    lines.append("|---|---:|")
    for kw in keywords:
        lines.append(f"| {kw} | {by_kw.get(kw, 0)} |")
    lines.append("")

    # 明细表
    lines.append("## 命中笔记明细")
    lines.append("")
    lines.append("| 关键词 | 标题 | 点赞 | 询问链接比例 | 评论(询问/总) | 标题关键词 | 评论高频词Top |")
    lines.append("|---|---|---:|---:|---:|---|---|")
    for r in sorted(results, key=lambda x: (x.keyword, -x.likes, -x.link_ask_ratio)):
        title_md = f"[{r.title}]({r.url})" if r.url else r.title
        tkw = "、".join(r.title_keywords) if r.title_keywords else "-"
        topw = "、".join([f"{w}({c})" for w, c in r.top_comment_words]) if r.top_comment_words else "-"
        lines.append(
            "| "
            + " | ".join(
                [
                    r.keyword or "-",
                    title_md.replace("\n", " "),
                    str(r.likes),
                    f"{r.link_ask_ratio:.1%}",
                    f"{r.link_ask_comments}/{r.total_comments}",
                    tkw,
                    topw,
                ]
            )
            + " |"
        )
    lines.append("")

    # 全局评论高频词（只统计命中笔记）
    all_comments: list[str] = []
    for r in results:
        # 这里只能用“词表统计”的结果近似；为保证一致性，直接复用 top_comment_words 的输入逻辑更好
        # 但 NoteResult 未保留原始 comments，这里就对 top_comment_words 进行合并近似（可接受的报表摘要）
        for w, c in r.top_comment_words:
            all_comments.extend([w] * c)
    global_counter = Counter(all_comments)
    lines.append("## 命中笔记评论高频词（近似汇总）")
    lines.append("")
    lines.append("| 词 | 频次 |")
    lines.append("|---|---:|")
    for w, c in global_counter.most_common(20):
        lines.append(f"| {w} | {c} |")
    lines.append("")

    return "\n".join(lines)


def parse_headers_json(headers_json: str | None) -> dict[str, str]:
    if not headers_json:
        return {}
    data = json.loads(headers_json)
    if not isinstance(data, dict):
        raise ValueError("--headers-json 必须是 JSON 对象，如 {\"Authorization\":\"Bearer ...\"}")
    out: dict[str, str] = {}
    for k, v in data.items():
        out[str(k)] = str(v)
    return out


def main() -> int:
    parser = argparse.ArgumentParser(description="关键词热门笔记分析 -> Markdown 报表（适配任意关键词 API）")
    parser.add_argument("--mode", choices=["mock", "http"], default="mock")
    parser.add_argument("--keywords", default="独居好物,出租屋改造")
    parser.add_argument("--output", default="report.md")

    # http 模式参数
    parser.add_argument("--base-url", default="")
    parser.add_argument("--search-path", default="")
    parser.add_argument("--headers-json", default="")
    parser.add_argument("--keyword-param", default="keyword")
    parser.add_argument("--limit-param", default="limit")
    parser.add_argument("--limit", type=int, default=50)
    parser.add_argument("--timeout-s", type=float, default=20.0)

    # 分析参数
    parser.add_argument("--min-likes", type=int, default=1000)
    parser.add_argument("--min-link-ratio", type=float, default=0.10)
    parser.add_argument("--topk-title-keywords", type=int, default=5)
    parser.add_argument("--topk-comment-words", type=int, default=8)
    parser.add_argument(
        "--link-phrases",
        default="哪里买,求链接,链接,怎么买,求购买,求清单,求店铺,同款链接,购买链接,能发下链接,蹲链接,想要链接",
        help="用逗号分隔；用于统计“询问链接”评论占比",
    )

    args = parser.parse_args()

    keywords = [k.strip() for k in args.keywords.split(",") if k.strip()]
    link_phrases = [p.strip() for p in str(args.link_phrases).split(",") if p.strip()]

    if args.mode == "mock":
        client: NotesClient = MockClient()
    else:
        if not args.base_url or not args.search_path:
            raise SystemExit("mode=http 时必须提供 --base-url 与 --search-path")
        headers = parse_headers_json(args.headers_json) if args.headers_json else {}
        client = HttpClient(
            base_url=args.base_url,
            search_path=args.search_path,
            timeout_s=args.timeout_s,
            headers=headers,
            keyword_param=args.keyword_param,
            limit_param=args.limit_param,
            limit=args.limit,
        )

    all_notes: list[Note] = []
    for kw in keywords:
        notes = client.fetch_hot_notes(kw)
        all_notes.extend(notes)

    analyzed: list[NoteResult] = [
        analyze_note(
            n,
            topk_title_keywords=args.topk_title_keywords,
            topk_comment_words=args.topk_comment_words,
            link_phrases=link_phrases,
        )
        for n in all_notes
    ]

    filtered = [
        r
        for r in analyzed
        if (r.likes > args.min_likes) and (r.link_ask_ratio > args.min_link_ratio)
    ]

    md = to_markdown_report(
        filtered,
        keywords=keywords,
        min_likes=args.min_likes,
        min_link_ratio=args.min_link_ratio,
        generated_at=datetime.now(),
        link_phrases=link_phrases,
    )

    with open(args.output, "w", encoding="utf-8") as f:
        f.write(md)

    print(f"OK: wrote {args.output} (matched {len(filtered)}/{len(analyzed)} notes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

