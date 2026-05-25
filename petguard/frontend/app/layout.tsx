import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'PetGuard — AI 宠物情绪守护',
  description: '多模态感知理解宠物状态，异常应激主动告警和安抚，生成可信照护记录',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&display=swap" rel="stylesheet" />
      </head>
      <body className="min-h-screen antialiased">
        {/* 顶部导航 */}
        <nav className="fixed top-0 left-0 right-0 z-50 bg-slate-900/80 backdrop-blur-md border-b border-slate-700/50">
          <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="text-2xl">🐾</span>
              <span className="text-xl font-bold gradient-text">PetGuard</span>
              <span className="text-xs text-slate-500 hidden sm:inline">AI 宠物情绪守护系统</span>
            </div>
            <div className="flex items-center gap-4 text-sm">
              <a href="/" className="text-slate-300 hover:text-white transition-colors">🏠 主人面板</a>
              <a href="/pet-shop" className="text-slate-300 hover:text-white transition-colors">🏪 宠物店后台</a>
              <span className="text-slate-600">|</span>
              <span className="text-emerald-400 flex items-center gap-1">
                <span className="w-2 h-2 bg-emerald-400 rounded-full animate-pulse" />
                系统在线
              </span>
            </div>
          </div>
        </nav>
        
        {/* 主内容 */}
        <main className="pt-14">
          {children}
        </main>
      </body>
    </html>
  );
}
