import os
from dotenv import load_dotenv
import openai
import pandas as pd

from xhs_paths import HOT_LIST_XLSX, PROJECT_ROOT

# 1. 明确指定加载 .env.local 文件
load_dotenv(PROJECT_ROOT / ".env.local")

# 2. 从环境变量中获取 Key
# 💡 请确认你在 .env.local 里的变量名到底是 DEEPSEEK_API_KEY 
# 还是 NEXT_PUBLIC_DEEPSEEK_API_KEY
api_key = os.getenv("DEEPSEEK_API_KEY") 

# 如果上面的拿不到，尝试拿 Next.js 常用的名字
if not api_key:
    api_key = os.getenv("NEXT_PUBLIC_DEEPSEEK_API_KEY")

# --- 调试代码：运行成功后可以删掉 ---
if api_key:
    print(f"✅ 成功读取 Key: {api_key[:6]}******") # 只打印前6位，安全
else:
    print("❌ 错误：在 .env.local 中未找到任何 Key，请检查变量名！")
# -------------------------------

# 3. 配置 AI 大脑
client = openai.OpenAI(
    api_key=api_key, 
    base_url="https://api.deepseek.com"
)

# ... 后面生成内容的逻辑保持不变 ...

def generate_content(title):
    print(f"🎨 正在为标题生成爆款素材：{title}")
    
    prompt = f"""
    你是一个拥有千万粉丝的种草博主，擅长‘视觉重塑’。
    请针对爆款标题：'{title}'，完成以下任务：
    
    1. 【小红书文案】：要求有呼吸感，多用Emoji，强调‘租房党幸福感’，包含3个痛点和解决方案。
    2. 【AI 绘图指令】：提供3组 Midjourney 提示词，描述温馨、真实、有生活气息的租房场景。
    3. 【短视频黄金脚本】：15秒逻辑。0-3s钩子，3-12s产品展示，12-15s引导点赞。
    
    请用 Markdown 格式输出。
    """
    
    response = client.chat.completions.create(
        model="deepseek-chat",
        messages=[{"role": "user", "content": prompt}]
    )
    return response.choices[0].message.content

# 1. 读取之前的侦察结果
df = pd.read_excel(HOT_LIST_XLSX)

# 2. 拿第一个爆款标题进行“洗稿重塑”
target_title = df.iloc[0]['标题'] # 自动取 Excel 第一行
final_package = generate_content(target_title)

# 3. 保存素材包
output_md = PROJECT_ROOT / "data" / "今日发布素材包.md"
output_md.parent.mkdir(parents=True, exist_ok=True)
with open(output_md, "w", encoding="utf-8") as f:
    f.write(final_package)
print(f"✨ 素材工厂加工完毕！请查看：{output_md}")
