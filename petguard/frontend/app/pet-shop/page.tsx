'use client';

import { useState, useEffect } from 'react';
import DailyReport from '@/components/DailyReport';

const PET_ID = 'demo-cat-001';
const PET_NAME = '豆包';

export default function PetShopPage() {
  const [report, setReport] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [shareUrl, setShareUrl] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetchReport();
  }, []);

  const fetchReport = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/report/${PET_ID}?pet_name=${PET_NAME}`);
      if (res.ok) {
        const data = await res.json();
        setReport(data);
      }
    } catch (e) {
      console.error('获取日报失败:', e);
    }
    setLoading(false);
  };

  const handleShare = () => {
    const url = `${window.location.origin}/report/${PET_ID}`;
    setShareUrl(url);
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }).catch(() => {});
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-6">
      {/* 顶部：宠物店信息 */}
      <div className="mb-8">
        <div className="flex items-center justify-between mb-2">
          <div>
            <h1 className="text-2xl font-bold text-white flex items-center gap-2">
              <span>🏪</span> 宠物店后台
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              萌爪宠物生活馆 · 寄养照护管理
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={fetchReport}
              className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-slate-300 text-sm rounded-xl transition-colors"
            >
              🔄 刷新日报
            </button>
            <button
              onClick={handleShare}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-sm rounded-xl transition-colors"
            >
              {copied ? '✅ 已复制' : '🔗 分享给客户'}
            </button>
          </div>
        </div>
      </div>

      {/* 寄养宠物列表 */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        {[
          { name: '豆包', species: '英短蓝猫', owner: '张先生', status: '寄养中', days: 3, avatar: '🐱' },
          { name: '旺财', species: '金毛', owner: '李女士', status: '日托', days: 1, avatar: '🐶' },
          { name: '咪咪', species: '布偶猫', owner: '王小姐', status: '寄养中', days: 5, avatar: '🐱' },
        ].map((pet, i) => (
          <div 
            key={i}
            className={`
              glass-card rounded-2xl p-4 cursor-pointer transition-all hover:scale-[1.02]
              ${i === 0 ? 'ring-2 ring-indigo-500/50' : 'hover:ring-1 hover:ring-slate-500/30'}
            `}
          >
            <div className="flex items-center gap-3 mb-3">
              <span className="text-3xl">{pet.avatar}</span>
              <div>
                <p className="text-white font-medium">{pet.name}</p>
                <p className="text-xs text-slate-400">{pet.species}</p>
              </div>
              <span className={`
                ml-auto px-2 py-0.5 rounded-full text-xs
                ${pet.status === '寄养中' ? 'bg-indigo-500/20 text-indigo-300' : 'bg-cyan-500/20 text-cyan-300'}
              `}>
                {pet.status}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>👤 {pet.owner}</span>
              <span>📅 第 {pet.days} 天</span>
            </div>
            {i === 0 && (
              <div className="mt-2 pt-2 border-t border-slate-700/50">
                <span className="text-xs text-emerald-400">🟢 今日状态良好</span>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* 日报详情 */}
      <div className="mb-6">
        <h2 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
          <span>📋</span> {PET_NAME} · 照护日报
        </h2>
        <DailyReport report={report} loading={loading} />
      </div>

      {/* 信任度展示 */}
      <div className="glass-card rounded-2xl p-5 mt-6">
        <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
          <span>⭐</span> 宠物店信任度评分
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            { label: '照护透明度', score: 98, icon: '🔍', desc: '高于 95% 同行' },
            { label: '异常响应速度', score: 92, icon: '⚡', desc: '平均 3.2 分钟' },
            { label: '客户满意度', score: 4.9, icon: '❤️', desc: '基于 127 条评价', suffix: '/5' },
          ].map((item, i) => (
            <div key={i} className="bg-slate-800/50 rounded-xl p-4 text-center">
              <p className="text-2xl mb-2">{item.icon}</p>
              <p className="text-3xl font-bold text-white">
                {item.score}{item.suffix || '%'}
              </p>
              <p className="text-sm text-slate-300 mt-1">{item.label}</p>
              <p className="text-xs text-slate-500 mt-1">{item.desc}</p>
            </div>
          ))}
        </div>
        <p className="text-center text-xs text-slate-600 mt-4">
          🔒 数据由 PetGuard AI 守护系统自动生成 · 不可篡改 · 客户可随时查看
        </p>
      </div>
    </div>
  );
}
