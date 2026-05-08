import asyncio
from playwright.async_api import async_playwright

async def save_auth():
    async with async_playwright() as p:
        # 启动浏览器，显示界面
        browser = await p.chromium.launch(headless=False)
        # 指定存储登录状态的文件名
        context = await browser.new_context()
        page = await context.new_page()

        print("🚀 正在打开登录页...")
        await page.goto("https://www.xiaohongshu.com")
        
        print("💡 请在弹出的浏览器中完成扫码登录！")
        print("⏳ 我会等你 60 秒，登录成功后请不要关闭浏览器...")
        
        # 等待 60 秒让你扫码
        await page.wait_for_timeout(60000)
        
        # 保存登录状态到本地文件
        await context.storage_state(path="auth_state.json")
        print("✅ 登录状态已保存到 auth_state.json！现在可以关闭浏览器了。")
        await browser.close()

if __name__ == "__main__":
    asyncio.run(save_auth())