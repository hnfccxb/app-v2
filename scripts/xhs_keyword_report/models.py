"""数据模型：与外部「关键词搜索」接口返回 JSON 对齐，可按实际字段名映射。"""

from __future__ import annotations

from pydantic import BaseModel, Field


class Comment(BaseModel):
    text: str = Field(default="", description="评论正文")


class Note(BaseModel):
    """单条笔记：字段名可按合作方 API 文档调整。"""

    note_id: str
    keyword: str = Field(description="抓取时使用的关键词")
    title: str = ""
    likes: int = Field(default=0, ge=0, description="点赞量")
    comments: list[Comment] = Field(default_factory=list)


class SearchPage(BaseModel):
    """单页搜索结果。"""

    notes: list[Note] = Field(default_factory=list)
    cursor: str | None = Field(default=None, description="下一页游标，无则已到末尾")
