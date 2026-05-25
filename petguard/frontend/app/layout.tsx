import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: '宠在声边 PetEcho — 宠物情绪照护',
  description: '用熟悉的声音安托寄养中的小情绪，生成可信照护记录',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@400;500;700;800&family=Nunito:wght@500;700;800;900&display=swap" rel="stylesheet" />
      </head>
      <body className="min-h-screen antialiased">
        {/* 顶部导航 */}
        <nav className="fixed top-0 left-0 right-0 z-50 bg-[#fffdf7]/88 backdrop-blur-md border-b border-[#f4c985]/70 shadow-[0_10px_28px_rgba(154,86,23,0.08)]">
          <div className="max-w-6xl mx-auto px-4 min-h-16 py-2 flex flex-col gap-2 sm:h-16 sm:flex-row sm:items-center sm:justify-between sm:py-0">
            <div className="flex items-center gap-3 min-w-0">
              <span className="text-2xl shrink-0">🐾</span>
              <span className="text-xl font-black gradient-text truncate">宠在声边 PetEcho</span>
              <span className="text-xs text-[#9b6a3a] hidden md:inline">用熟悉的声音安托小情绪</span>
            </div>
            <div className="flex items-center gap-3 text-sm overflow-x-auto whitespace-nowrap pb-1 sm:pb-0">
              <a href="/" className="text-[#7a3b12] hover:text-[#f56d5f] font-medium transition-colors">🏠 主人面板</a>
              <a href="/pet-shop" className="text-[#7a3b12] hover:text-[#f56d5f] font-medium transition-colors">🏪 宠物店后台</a>
              <span className="text-[#ddb06d]">|</span>
              <span className="text-[#3f8f67] flex items-center gap-1">
                <span className="w-2 h-2 bg-[#4a9f75] rounded-full animate-pulse" />
                系统在线
              </span>
            </div>
          </div>
        </nav>
        
        {/* 主内容 */}
        <main className="pt-24 sm:pt-16">
          {children}
        </main>
      </body>
    </html>
  );
}
