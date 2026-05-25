'use client';

interface PetStatusCardProps {
  petName: string;
  state: string;
  stateDisplay: string;
  alertLevel: string;
  anxietyScore: number;
  todaySummary: Record<string, number>;
  todayAlerts: number;
  connected: boolean;
}

// 行为→emoji 映射
const BEHAVIOR_EMOJI: Record<string, string> = {
  sleeping: '💤', resting: '😌', playing: '🎾', walking: '🚶',
  eating: '🍽', pacing: '🔄', grooming: '🧹', hiding: '🙈',
  scratching: '💅', aggressive: '😾',
};

// 状态→背景色
const STATE_BG: Record<string, string> = {
  sleeping: 'from-slate-600 to-slate-800',
  resting: 'from-cyan-600 to-blue-800',
  playing: 'from-emerald-600 to-teal-800',
  exploring: 'from-violet-600 to-purple-800',
  eating: 'from-amber-600 to-orange-800',
  mild_anxiety: 'from-yellow-600 to-amber-800',
  moderate_anxiety: 'from-orange-600 to-red-800',
  stress: 'from-red-600 to-rose-800',
  suspected_discomfort: 'from-red-500 to-pink-700',
};

// 告警等级→样式
const ALERT_COLORS: Record<string, { ring: string; badge: string }> = {
  none: { ring: 'ring-slate-500/30', badge: 'bg-slate-600 text-slate-300' },
  info: { ring: 'ring-blue-500/30', badge: 'bg-blue-600 text-blue-200' },
  warning: { ring: 'ring-amber-500/50', badge: 'bg-amber-600 text-amber-200' },
  critical: { ring: 'ring-red-500/70 alert-pulse', badge: 'bg-red-600 text-red-200 animate-pulse' },
};

export default function PetStatusCard({
  petName, state, stateDisplay, alertLevel, anxietyScore,
  todaySummary, todayAlerts, connected
}: PetStatusCardProps) {
  const bgGradient = STATE_BG[state] || 'from-slate-600 to-slate-800';
  const alertStyle = ALERT_COLORS[alertLevel] || ALERT_COLORS.none;
  const isAnxious = ['mild_anxiety', 'moderate_anxiety', 'stress'].includes(state);

  // 排序行为分布（按占比从高到低）
  const sortedBehaviors = Object.entries(todaySummary || {})
    .sort(([, a], [, b]) => b - a)
    .slice(0, 5);

  return (
    <div className={`
      relative overflow-hidden rounded-2xl bg-gradient-to-br ${bgGradient}
      ring-2 ${alertStyle.ring} transition-all duration-500
      ${isAnxious ? 'status-card-glow' : ''}
    `}>
      {/* 装饰背景 */}
      <div className="absolute inset-0 opacity-10">
        <div className="absolute -top-20 -right-20 w-64 h-64 rounded-full bg-white/20 blur-3xl" />
        <div className="absolute -bottom-20 -left-20 w-48 h-48 rounded-full bg-white/10 blur-3xl" />
      </div>

      <div className="relative p-6">
        {/* 顶部：连接状态 + 告警徽章 */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <span className={`w-2.5 h-2.5 rounded-full ${connected ? 'bg-emerald-400' : 'bg-red-400'} animate-pulse`} />
            <span className="text-xs text-white/60">
              {connected ? '实时监测中' : '连接中...'}
            </span>
          </div>
          {alertLevel !== 'none' && (
            <span className={`px-3 py-1 rounded-full text-xs font-medium ${alertStyle.badge}`}>
              {alertLevel === 'critical' ? '🔴 紧急告警' : 
               alertLevel === 'warning' ? '🟠 中度关注' : '🟢 轻微异常'}
            </span>
          )}
        </div>

        {/* 中央：宠物状态大字 */}
        <div className="text-center py-6">
          <div className="text-7xl mb-3">
            {isAnxious ? '😿' : state === 'sleeping' ? '😴' : 
             state === 'playing' ? '😸' : state === 'resting' ? '😌' : '🐱'}
          </div>
          <h2 className="text-3xl font-bold text-white mb-1">{petName}</h2>
          <p className="text-2xl text-white/80 font-medium">{stateDisplay}</p>
          
          {/* 焦虑评分条 */}
          <div className="mt-4 max-w-xs mx-auto">
            <div className="flex justify-between text-xs text-white/50 mb-1">
              <span>放松</span>
              <span>焦虑指数: {Math.round(anxietyScore * 100)}%</span>
              <span>应激</span>
            </div>
            <div className="h-2 bg-white/20 rounded-full overflow-hidden">
              <div 
                className={`h-full rounded-full transition-all duration-1000 ${
                  anxietyScore > 0.7 ? 'bg-red-500' :
                  anxietyScore > 0.3 ? 'bg-amber-500' : 'bg-emerald-500'
                }`}
                style={{ width: `${Math.min(100, anxietyScore * 100)}%` }}
              />
            </div>
          </div>
        </div>

        {/* 底部：行为分布条 */}
        {sortedBehaviors.length > 0 && (
          <div className="mt-4">
            <p className="text-xs text-white/50 mb-2">📊 今日活动分布</p>
            <div className="flex h-6 rounded-full overflow-hidden bg-white/10">
              {sortedBehaviors.map(([behavior, pct]) => {
                const colors: Record<string, string> = {
                  sleeping: 'bg-indigo-400', resting: 'bg-cyan-400',
                  playing: 'bg-emerald-400', walking: 'bg-violet-400',
                  eating: 'bg-amber-400', pacing: 'bg-orange-400',
                  grooming: 'bg-pink-400',
                };
                return (
                  <div
                    key={behavior}
                    className={`${colors[behavior] || 'bg-slate-400'} transition-all duration-500`}
                    style={{ width: `${pct}%` }}
                    title={`${behavior}: ${pct}%`}
                  />
                );
              })}
            </div>
            <div className="flex flex-wrap gap-2 mt-2">
              {sortedBehaviors.map(([behavior, pct]) => (
                <span key={behavior} className="text-xs text-white/60 flex items-center gap-1">
                  <span>{BEHAVIOR_EMOJI[behavior] || '❓'}</span>
                  <span>{behavior}</span>
                  <span>{pct}%</span>
                </span>
              ))}
            </div>
          </div>
        )}

        {/* 统计数字 */}
        <div className="grid grid-cols-3 gap-3 mt-4 pt-4 border-t border-white/10">
          <div className="text-center">
            <p className="text-2xl font-bold text-white">{todayAlerts}</p>
            <p className="text-xs text-white/50">今日告警</p>
          </div>
          <div className="text-center">
            <p className="text-2xl font-bold text-white">
              {todaySummary?.sleeping || 0}%
            </p>
            <p className="text-xs text-white/50">睡眠占比</p>
          </div>
          <div className="text-center">
            <p className="text-2xl font-bold text-emerald-300">
              {anxietyScore < 0.2 ? '😊 良好' : anxietyScore < 0.5 ? '😐 关注' : '😟 警戒'}
            </p>
            <p className="text-xs text-white/50">综合评估</p>
          </div>
        </div>
      </div>
    </div>
  );
}
