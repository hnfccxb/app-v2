import asyncio
from playwright.async_api import async_playwright
import pandas as pd

from xhs_paths import HOT_LIST_XLSX, PROJECT_ROOT, ensure_data_dir

async def run_super_scout():
    async with async_playwright() as p:
        # 指定一个文件夹来存放浏览器数据（模拟真实用户 profile）
        user_data_dir = str(PROJECT_ROOT / "xhs_user_data")
        
        # 启动持久化上下文
        context = await p.chromium.launch_persistent_context(
            user_data_dir,
            headless=False, # 必须看得见，方便第一次登录
            args=[
                '--disable-blink-features=AutomationControlled', # 隐藏机器人特征
                '--no-sandbox'
            ],
            viewport={'width': 1280, 'height': 800}
        )
        
        page = context.pages[0] if context.pages else await context.new_page()
        
        # 1. 访问首页，检查是否需要登录
        await page.goto("https://www.xiaohongshu.com")
        await page.wait_for_timeout(3000)
        
        # 检查是否还在登录页或有登录弹窗
        if await page.query_selector(".login-container") or await page.query_selector(".login-modal"):
            print("⚠️ 检测到需要登录，请在弹出的浏览器中完成扫码...")
            # 第一次运行你扫码，以后只要文件夹还在，就不用扫了
            # 我们给 60 秒时间让你操作
            await page.wait_for_timeout(60000) 
        
        # 2. 执行搜索
        keyword = "独居好物"
        print(f"🚀 环境已就绪，正在搜索：{keyword}")
        await page.goto(f"https://www.xiaohongshu.com/search_result?keyword={keyword}")
        
        # 等待内容加载（改用更稳健的等待方式）
        try:
            # 等待至少一个帖子卡片出现
            await page.wait_for_selector(".note-item", timeout=15000)
        except:
            print("❌ 搜索结果加载超时，可能触发了滑块验证，请在浏览器里手动点一下。")
            await page.wait_for_timeout(20000) # 给你时间手动处理

        # 3. 抓取数据
        notes = await page.query_selector_all(".note-item")
        print(f"🔍 成功截获 {len(notes)} 条爆款数据！")
        
        notes_data = []
        for note in notes[:12]:
            try:
                title_el = await note.query_selector(".title") # 尝试抓标题类名
                title = await title_el.inner_text() if title_el else "无标题"
                
                author_el = await note.query_selector(".author") # 尝试抓作者
                author = await author_el.inner_text() if author_el else "未知作者"
                
                notes_data.append({"标题": title, "作者": author})
            except:
                continue

        if notes_data:
            ensure_data_dir()
            df = pd.DataFrame(notes_data)
            df.to_excel(HOT_LIST_XLSX, index=False)
            print(f"✅ 数据已入库：{HOT_LIST_XLSX}")
        
        # 保持一下，不要立刻关闭，让你看一眼结果
        await page.wait_for_timeout(5000)
        await context.close()

if __name__ == "__main__":
    asyncio.run(run_super_scout())