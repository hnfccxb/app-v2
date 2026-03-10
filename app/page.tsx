'use client';

import React, { useState, useEffect, useRef } from 'react';

const DAILY_FREE_LIMIT = 3;
const LOCAL_KEY = 'free_quota_status';

function getToday() {
  // 标准化为 yyyy-mm-dd
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}
function getStoredQuota(): { date: string; count: number } {
  if (typeof window === 'undefined') return { date: getToday(), count: DAILY_FREE_LIMIT };
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) throw 0;
    const parsed = JSON.parse(raw);
    if (!parsed.date || typeof parsed.count !== 'number') throw 0;
    return parsed;
  } catch {
    return { date: getToday(), count: DAILY_FREE_LIMIT };
  }
}
function setStoredQuota(date: string, count: number) {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify({ date, count }));
  } catch {}
}

export default function Home() {
  const [input, setInput] = useState('');
  const [pending, setPending] = useState(false);
  const [showResult, setShowResult] = useState(false);
  const [steps, setSteps] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [freeQuota, setFreeQuota] = useState<{
    date: string;
    count: number;
  }>({ date: getToday(), count: DAILY_FREE_LIMIT });

  // 付费弹窗控制
  const [showPaywall, setShowPaywall] = useState(false);
  const modalRef = useRef<HTMLDivElement>(null);

  // 初始化读取 localStorage
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const stored = getStoredQuota();
    // 新一天自动重置
    const today = getToday();
    if (stored.date !== today) {
      setFreeQuota({ date: today, count: DAILY_FREE_LIMIT });
      setStoredQuota(today, DAILY_FREE_LIMIT);
    } else {
      setFreeQuota(stored);
    }
  }, []);

  // 防止背景滚动
  useEffect(() => {
    if (showPaywall) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [showPaywall]);

  // 关闭弹窗时，如果 Esc 按键
  useEffect(() => {
    if (!showPaywall) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowPaywall(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showPaywall]);

  const handleGenerate = async () => {
    if (pending || !input.trim()) return;
    // 免费额度用尽：弹出 paywall
    if (freeQuota.count <= 0) {
      setShowPaywall(true);
      return;
    }
    setPending(true);
    setShowResult(false);
    setError(null);
    setSteps([]);

    try {
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userInput: input }),
      });

      const data = (await res.json().catch(() => null)) as
        | { content?: unknown; error?: unknown }
        | null;

      if (!res.ok) {
        const msg =
          typeof data?.error === 'string'
            ? data.error
            : `Request failed: ${res.status}`;
        throw new Error(msg);
      }

      const content = typeof data?.content === 'string' ? data.content : '';
      if (!content.trim()) throw new Error('AI returned empty content.');

      // 解析 AI 返回的 3 步：按行拆分，去掉序号前缀，最多取 3 条
      const parsed = content
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => l.replace(/^\s*\d+\s*[\.\、\)\-]\s*/, ''))
        .slice(0, 3);

      setSteps(parsed.length ? parsed : [content.trim()]);
      setShowResult(true);

      // ⭐ 成功返回才计数
      const today = getToday();
      let newCount = freeQuota.count;
      // 只能当天 count-1
      if (freeQuota.date === today && freeQuota.count > 0) {
        newCount = freeQuota.count - 1;
      }
      setFreeQuota({ date: today, count: newCount });
      setStoredQuota(today, newCount);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Unknown error';
      setError(msg);
      setShowResult(true);
    } finally {
      setPending(false);
    }
  };

  // 付费弹窗阻止点击冒泡
  const handleModalClick = (e: React.MouseEvent) => {
    e.stopPropagation();
  };

  return (
    <main className="min-h-screen bg-black text-white flex flex-col">
      {/* Navbar */}
      <nav className="w-full flex justify-between items-center px-8 py-6">
        <span className="text-2xl font-bold tracking-wide bg-gradient-to-r from-[#53e4ff] to-[#b983ff] bg-clip-text text-transparent select-none drop-shadow-lg">
          3800W.AI
        </span>
        <button className="px-6 py-2 rounded-full font-medium text-white bg-gradient-to-r from-[#304ffe] to-[#18ffff] hover:opacity-90 transition">
          登录
        </button>
      </nav>
      {/* Hero Section */}
      <section className="flex flex-1 flex-col justify-center items-center text-center px-4 w-full max-w-2xl mx-auto">
        <h1 className="text-5xl md:text-7xl font-extrabold bg-gradient-to-r from-[#53e4ff] via-[#63ffd3] to-[#b983ff] bg-clip-text text-transparent mb-6 drop-shadow-[0_4px_32px_rgba(89,255,255,0.20)]">
          打造你的AI工作流
        </h1>
        <p className="text-lg md:text-2xl text-gray-300 font-light mb-12 max-w-xl">
          让AI赋能企业与个人，高效连接未来。极致简约，极致智能。
        </p>
        
        {/* 免费额度文字 */}
        <div className="w-full max-w-xl text-xs mb-3 select-none text-gray-400 text-left px-2" style={{letterSpacing: '0.01em'}}>
          剩余免费次数：
          <span className={
            freeQuota.count === 0
              ? "font-bold text-[#ffbb00] dark:text-[#c57aff] drop-shadow-[0_0_8px_rgba(191,106,255,0.4)]"
              : "font-bold text-gray-200"
          }>
            {freeQuota.count}/{DAILY_FREE_LIMIT}
          </span>
        </div>

        {/* 极简高级感输入框 */}
        <input
          type="text"
          className={`
            w-full max-w-xl outline-none transition
            rounded-2xl placeholder-gray-400 px-6 py-4 mb-6 bg-black/[.38]
            border border-[#53e4ff]/30 
            focus:border-[#b983ff] focus:ring-2 focus:ring-[#53e4ff]/40
            text-lg shadow-inner backdrop-blur-md
            ${pending ? 'opacity-50 pointer-events-none' : ''}
          `}
          placeholder="输入你的职业或痛点（例：我是自媒体，每天都爆款标题想破头）"
          value={input}
          disabled={pending}
          onChange={(e) => setInput(e.target.value)}
          autoFocus
        />

        {/* 交互主按钮（根据免费次数变色/变内容） */}
        <button
          className={`
            relative w-full max-w-xl flex justify-center items-center
            px-10 py-4 text-lg font-semibold rounded-full shadow-lg transition
            before:absolute before:inset-0 before:rounded-full
            ${pending
              ? 'animate-pulse brightness-125 cursor-not-allowed'
              : freeQuota.count === 0
                ? 'bg-gradient-to-r from-[#ffbb00] via-[#c57aff] to-[#7e48eb] hover:scale-105 active:scale-95'
                : 'bg-gradient-to-r from-[#304ffe] via-[#53e4ff] to-[#63ffd3] hover:scale-105 active:scale-95'}
            ${freeQuota.count === 0
              ? 'before:bg-gradient-to-r before:from-[#ffbb00]/30 before:to-[#c57aff]/30'
              : 'before:bg-gradient-to-r before:from-[#53e4ff]/40 before:to-[#b983ff]/40'}
            before:blur-xl before:opacity-70 before:z-[-1]
          `}
          onClick={handleGenerate}
          disabled={pending || !input.trim()}
        >
          {pending ? (
            <span className="flex items-center gap-2">
              <svg className="animate-spin h-6 w-6 text-[#63ffd3]" viewBox="0 0 48 48" fill="none">
                <circle className="opacity-20" cx="24" cy="24" r="20" stroke="#63ffd3" strokeWidth="4"/>
                <path d="M44 24c0-11.046-8.954-20-20-20" stroke="#53e4ff" strokeWidth="4" strokeLinecap="round"/>
              </svg>
              <span className="drop-shadow-md">AI核心算力调度中...</span>
            </span>
          ) : freeQuota.count === 0 ? (
              <span>
                升级 PRO 版本解锁无限算力
                <span className="text-xs font-bold ml-2 bg-gradient-to-r from-[#ffbb00] to-[#c57aff] bg-clip-text text-transparent">($9.9/月)</span>
              </span>
            ) : (
              <span>一键生成专属AI工作流</span>
            )}
        </button>

        {/* Glassmorphism 结果 */}
        {showResult && (
          <div
            className="
              mt-10 w-full max-w-xl
              p-7 rounded-2xl
              backdrop-blur-[8px] border border-white/20 bg-white/10
              shadow-2xl
              flex flex-col items-start
              animate-fade-in
              relative
              before:content-[''] before:absolute before:inset-0
              before:rounded-2xl before:z-[-1]
              before:bg-gradient-to-tr before:from-[#53e4ff]/30 before:to-[#b983ff]/20
            "
          >
            <span
              className="
                text-base font-bold py-1 px-4 mb-3 rounded-xl
                bg-gradient-to-r from-[#53e4ff] via-[#63ffd3] to-[#b983ff] bg-clip-text text-transparent
                animate-gradient-x uppercase tracking-wider
              "
            >
              你的非线性杠杆方案
            </span>
            {error ? (
              <div className="w-full rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">
                {error}
              </div>
            ) : steps.length ? (
              <ol className="list-decimal pl-6 space-y-2 text-lg font-medium text-white/90">
                {steps.map((step, i) => (
                  <li
                    key={i}
                    className="drop-shadow-[0_2px_12px_rgba(89,255,255,0.11)]"
                  >
                    {step}
                  </li>
                ))}
              </ol>
            ) : (
              <div className="text-sm text-white/60">等待生成结果…</div>
            )}
          </div>
        )}

        {/* 付费弹窗 */}
        {showPaywall && (
          <div
            className="fixed z-50 inset-0 flex items-center justify-center bg-black/[.74] backdrop-blur-[6px] animate-fade-in paywall-portal"
            onClick={() => setShowPaywall(false)}
          >
            <div
              ref={modalRef}
              className="relative w-full max-w-lg px-8 py-10 rounded-3xl border border-purple-400/30 bg-gradient-to-br from-[#19172b]/90 via-[#16113e]/80 to-[#2e273f]/90 shadow-[0_4px_48px_8px_rgba(147,71,255,0.25)] glass-effect"
              style={{
                boxShadow: '0 2px 48px 0 rgba(255,187,0,0.1), 0 1.5px 40px 0 rgba(159,150,255,.18)'
              }}
              onClick={handleModalClick}
            >
              {/* 关闭按钮 */}
              <button
                className="absolute top-4 right-4 rounded-full p-2 bg-white/5 hover:bg-white/10 transition text-lg"
                onClick={() => setShowPaywall(false)}
                tabIndex={0}
                aria-label="关闭"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width={20} height={20} className="text-gray-300" fill="none" viewBox="0 0 20 20"><path stroke="#A084FF" strokeWidth="2" strokeLinecap="round" d="M5 5l10 10M15 5L5 15"/></svg>
              </button>

              {/* 标题 */}
              <div className="text-2xl md:text-3xl font-extrabold animate-gradient-x bg-gradient-to-r from-[#ffbb00] via-[#c57aff] to-[#7e48eb] bg-clip-text text-transparent tracking-wider mb-3 drop-shadow-[0_2px_18px_rgba(147,71,255,0.18)]">
                解锁你的非线性增长
              </div>
              <div className="text-base/loose text-gray-300 font-medium mb-8 tracking-wide">
                变现，不止快人一步，更要遥遥领先。
              </div>
              
              <ul className="space-y-4 mb-7">
                <li className="flex items-start gap-3">
                  <span className="block mt-1 text-xl text-gradient-gold">
                    <svg width={24} height={24} fill="none" viewBox="0 0 24 24"><circle cx={12} cy={12} r={12} fill="url(#a)"/><path d="M8 12l3 3 5-5" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/><defs><linearGradient id="a" x1="0" x2="24" y1="0" y2="24" gradientUnits="userSpaceOnUse"><stop stopColor="#ffe27a"/><stop offset="1" stopColor="#ffbb00"/></linearGradient></defs></svg>
                  </span>
                  <span>
                    <span className="font-bold text-white">无限制调用：</span>
                    Pro 会员畅享无限 AI 工作流生成
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="block mt-1 text-xl text-gradient-purple">
                    <svg width={24} height={24} fill="none" viewBox="0 0 24 24"><circle cx={12} cy={12} r={12} fill="url(#b)"/><path d="M10 10.5l2 2 3-3" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/><defs><linearGradient id="b" x1="24" y1="0" x2="0" y2="24" gradientUnits="userSpaceOnUse"><stop stopColor="#c57aff"/><stop offset="1" stopColor="#7e48eb"/></linearGradient></defs></svg>
                  </span>
                  <span>
                    <span className="font-bold text-white">独家变现模型：</span>
                    解锁量身定制的高收益 SaaS 增长方案
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="block mt-1 text-xl text-gradient-cyan">
                    <svg width={24} height={24} fill="none" viewBox="0 0 24 24"><circle cx={12} cy={12} r={12} fill="url(#c)"/><path d="M12 17v-5m0 0V7m0 5h5m-5 0H7" stroke="#fff" strokeWidth="2.5" strokeLinecap="round"/><defs><linearGradient id="c" x1="0" y1="0" x2="20" y2="24" gradientUnits="userSpaceOnUse"><stop stopColor="#63ffd3"/><stop offset="1" stopColor="#36d1c4"/></linearGradient></defs></svg>
                  </span>
                  <span>
                    <span className="font-bold text-white">优先 AI 算力：</span>
                    高峰期极速通过，无需排队
                  </span>
                </li>
              </ul>
              {/* 前往 Stripe 支付按钮：现在是能在新标签页打开的 <a> 链接 */}
              <a
                href="https://buy.stripe.com/test_9B6eVefmpg2A1XbdX58Ra00"
                target="_blank"
                rel="noopener"
                className="block w-full text-center rounded-full py-4 text-lg font-bold text-white shadow-[0_2px_24px_0_rgba(191,106,255,0.23)]
                  bg-gradient-to-r from-[#ffbb00] via-[#c57aff] to-[#7e48eb] hover:opacity-95 active:scale-98 transition
                  animate-fade-in
                  tracking-wide"
              >
                前往 Stripe 支付，立即解锁 PRO
              </a>
            </div>
            <style>{`
              .text-gradient-gold {
                background: linear-gradient(90deg,#ffe27a 10%,#ffbb00 90%);
                -webkit-background-clip: text;
                -webkit-text-fill-color: transparent;
                background-clip: text;
                text-fill-color: transparent;
              }
              .text-gradient-purple {
                background: linear-gradient(90deg,#c57aff 10%,#7e48eb 90%);
                -webkit-background-clip: text;
                -webkit-text-fill-color: transparent;
                background-clip: text;
                text-fill-color: transparent;
              }
              .text-gradient-cyan {
                background: linear-gradient(90deg,#63ffd3 10%,#36d1c4 90%);
                -webkit-background-clip: text;
                -webkit-text-fill-color: transparent;
                background-clip: text;
                text-fill-color: transparent;
              }
              .glass-effect {
                /* 微妙渐变发光和模糊质感融入暗黑风 */
                box-shadow: 0 0 20px 0 #7e48eb22, 0 4px 40px 8px #2e273f33;
                border: 1.5px solid #b983ff33;
                backdrop-filter: blur(16px) saturate(130%) brightness(1.10);
              }
              .paywall-portal {
                animation: fade-in 0.74s cubic-bezier(.38,.03,.41,1.15);
              }
            `}</style>
          </div>
        )}
      </section>
      {/* 动画 keyframe（可选，为fade-in/渐变效果） */}
      <style>{`
        @keyframes fade-in { from { opacity: 0; transform: translateY(40px);} to { opacity: 1; transform: none;} }
        .animate-fade-in { animation: fade-in 0.85s cubic-bezier(.56,.13,.52,1.23); }
        @keyframes gradient-x {
          0% { background-position: 0% 50%;}
          100% { background-position: 100% 50%;}
        }
        .animate-gradient-x {
          background-size: 200% 200%;
          animation: gradient-x 2.5s linear infinite alternate;
        }
      `}</style>
    </main>
  );
}