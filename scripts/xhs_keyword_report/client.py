"""HTTP 客户端：对接您已签约的数据服务商或官方开放平台 REST 接口。"""

from __future__ import annotations

import os
from typing import Any

import httpx

from models import Comment, Note, SearchPage


def _env(name: str, default: str | None = None) -> str | None:
    v = os.environ.get(name)
    if v is None or v.strip() == "":
        return default
    return v.strip()


def map_item_to_note(raw: dict[str, Any], keyword: str) -> Note:
    """
    将合作方单条笔记 JSON 转为内部模型。
    请按实际 API 字段名修改下列键名（常见别名已做一层兼容）。
    """
    nid = str(raw.get("note_id") or raw.get("id") or raw.get("noteId") or "")
    title = str(raw.get("title") or raw.get("desc") or "")
    likes = int(raw.get("likes") or raw.get("liked_count") or raw.get("like_count") or 0)

    comments_raw = raw.get("comments") or raw.get("comment_list") or []
    comments: list[Comment] = []
    if isinstance(comments_raw, list):
        for cr in comments_raw:
            if isinstance(cr, str):
                comments.append(Comment(text=cr))
            elif isinstance(cr, dict):
                text = str(cr.get("text") or cr.get("content") or "")
                comments.append(Comment(text=text))

    return Note(note_id=nid, keyword=keyword, title=title, likes=likes, comments=comments)


class XhsKeywordClient:
    """
    关键词搜索客户端。

    环境变量：
    - XHS_API_BASE：接口根地址，如 https://api.example.com/v1
    - XHS_API_KEY：Bearer Token（或按服务商要求改为 Header 名）
    - XHS_SEARCH_PATH：相对路径，默认 /notes/search
    """

    def __init__(self) -> None:
        self.base = _env("XHS_API_BASE", "")
        self.api_key = _env("XHS_API_KEY", "")
        self.search_path = _env("XHS_SEARCH_PATH", "/notes/search")

    def is_configured(self) -> bool:
        return bool(self.base and self.api_key)

    async def search_keyword(
        self,
        keyword: str,
        *,
        page_size: int = 20,
        cursor: str | None = None,
    ) -> SearchPage:
        if not self.is_configured():
            raise RuntimeError("请配置 XHS_API_BASE 与 XHS_API_KEY，或使用 --mock")

        url = self.base.rstrip("/") + self.search_path
        headers = {"Authorization": f"Bearer {self.api_key}"}
        payload: dict[str, Any] = {
            "keyword": keyword,
            "page_size": page_size,
        }
        if cursor:
            payload["cursor"] = cursor

        async with httpx.AsyncClient(timeout=60.0) as client:
            r = await client.post(url, json=payload, headers=headers)
            r.raise_for_status()
            data = r.json()

        # 以下结构为示例：请按实际返回调整 items / next_cursor 键名
        items = data.get("items") or data.get("notes") or data.get("data") or []
        if not isinstance(items, list):
            items = []
        next_cursor = data.get("next_cursor") or data.get("cursor")

        notes = [map_item_to_note(x, keyword) for x in items if isinstance(x, dict)]
        return SearchPage(notes=notes, cursor=next_cursor if isinstance(next_cursor, str) else None)
