# 关键词热门笔记分析 -> Markdown 报表

> 说明：小红书的非公开接口通常受服务条款/风控限制。此脚本仅提供“对接关键词搜索 API”的**适配框架**与数据分析逻辑，不包含绕过登录、破解签名或规避反爬的实现。

## 功能

- 按关键词抓取“热门笔记”
- 提取：
  - 标题关键词（基于 `jieba.analyse.extract_tags`）
  - 评论区高频词（词频统计 + 预置“求链接/哪里买”等询问链接短语命中）
- 过滤规则：
  - 点赞量 `> 1000`
  - 评论区“询问链接”比例 `> 10%`
- 输出 Markdown 报表（表格 + Top 词汇摘要）

## 安装

```bash
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
```

## 运行（Mock 演示，无需任何 API）

```bash
python xhs_keyword_report.py --mode mock --output report.md
```

## 运行（对接你自己的“关键词热门笔记 API”）

你需要提供一个可访问的 HTTPS 端点，并返回类似结构的数据（字段名可用参数映射）。

```bash
python xhs_keyword_report.py ^
  --mode http ^
  --base-url "https://your-api.example.com" ^
  --search-path "/xhs/keyword/hot_notes" ^
  --keywords "独居好物,出租屋改造" ^
  --output report.md
```

### API 返回 JSON 期望结构（示例）

```json
{
  "notes": [
    {
      "id": "note_123",
      "title": "独居女生必备收纳好物清单",
      "likes": 15320,
      "url": "https://www.example.com/note/123",
      "comments": [
        "姐妹哪里买？求链接",
        "求同款链接！",
        "好实用，感谢分享"
      ]
    }
  ]
}
```

## 常见调整点

- `--min-likes`、`--min-link-ratio`：阈值
- `--link-phrases`：询问链接短语（可自定义）
- `--topk-title-keywords`、`--topk-comment-words`：TopK 数量

