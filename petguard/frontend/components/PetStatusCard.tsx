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
  sleeping: 'from-[#ddf4d8] via-[#fffdf7] to-[#fff0cf]',
  resting: 'from-[#e5f4fa] via-[#fffdf7] to-[#ddf4d8]',
  playing: 'from-[#ddf4d8] via-[#fff7df] to-[#ffe8bf]',
  exploring: 'from-[#e5f4fa] via-[#fff7df] to-[#ffe1e9]',
  eating: 'from-[#fff0cf] via-[#ffe8bf] to-[#ffd59a]',
  mild_anxiety: 'from-[#fff0cf] via-[#ffe5b7] to-[#ffd59a]',
  moderate_anxiety: 'from-[#ffe8bf] via-[#ffd7c6] to-[#ffe1e9]',
  stress: 'from-[#ffe1e9] via-[#ffd2ca] to-[#ffc5ba]',
  suspected_discomfort: 'from-[#ffe1e9] via-[#ffd7c6] to-[#fff0cf]',
};

// 告警等级→样式
const ALERT_COLORS: Record<string, { ring: string; badge: string }> = {
  none: { ring: 'ring-[#f4c985]/60', badge: 'bg-[#fff0cf] text-[#9b6a3a]' },
  info: { ring: 'ring-[#9fd1df]/70', badge: 'bg-[#e5f4fa] text-[#3487a3]' },
  warning: { ring: 'ring-[#ffb650]/70', badge: 'bg-[#fff0cf] text-[#b36a11]' },
  critical: { ring: 'ring-[#f56d5f]/70 alert-pulse', badge: 'bg-[#ffe1e9] text-[#b94235] animate-pulse' },
};

export default function PetStatusCard({
  petName, state, stateDisplay, alertLevel, anxietyScore,
  todaySummary, todayAlerts, connected
}: PetStatusCardProps) {
  const bgGradient = STATE_BG[state] || 'from-[#fffdf7] to-[#fff0cf]';
  const alertStyle = ALERT_COLORS[alertLevel] || ALERT_COLORS.none;
  const isAnxious = ['mild_anxiety', 'moderate_anxiety', 'stress'].includes(state);

  // 排序行为分布（按占比从高到低）
  const sortedBehaviors = Object.entries(todaySummary || {})
    .sort(([, a], [, b]) => b - a)
    .slice(0, 5);

  return (
    <div className={`
      relative overflow-hidden rounded-2xl bg-gradient-to-br ${bgGradient}
      ring-2 ${alertStyle.ring} transition-all duration-500 shadow-[0_20px_50px_rgba(154,86,23,0.16)]
      ${isAnxious ? 'status-card-glow' : ''}
    `}>
      {/* 装饰背景 */}
      <div className="absolute inset-0 opacity-60">
        <div className="absolute -top-20 -right-20 w-64 h-64 rounded-full bg-white/60 blur-3xl" />
        <div className="absolute -bottom-20 -left-20 w-48 h-48 rounded-full bg-[#ffd59a]/40 blur-3xl" />
      </div>

      <div className="relative p-6">
        {/* 顶部：连接状态 + 告警徽章 */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <span className={`w-2.5 h-2.5 rounded-full ${connected ? 'bg-[#4a9f75]' : 'bg-[#f56d5f]'} animate-pulse`} />
            <span className="text-xs text-[#9b6a3a]">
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
          <h2 className="text-3xl font-black text-[#7a3b12] mb-1">{petName}</h2>
          <p className="text-2xl text-[#9b4d18] font-bold">{stateDisplay}</p>
          
          {/* 焦虑评分条 */}
          <div className="mt-4 max-w-xs mx-auto">
            <div className="flex justify-between text-xs text-[#9b6a3a] mb-1">
              <span>放松</span>
              <span>焦虑指数: {Math.round(anxietyScore * 100)}%</span>
              <span>应激</span>
            </div>
            <div className="h-2 bg-white/70 rounded-full overflow-hidden border border-[#f4c985]/60">
              <div 
                className={`h-full rounded-full transition-all duration-1000 ${
                  anxietyScore > 0.7 ? 'bg-[#f56d5f]' :
                  anxietyScore > 0.3 ? 'bg-[#ff9a1f]' : 'bg-[#4a9f75]'
                }`}
                style={{ width: `${Math.min(100, anxietyScore * 100)}%` }}
              />
            </div>
          </div>
        </div>

        {/* 底部：行为分布条 */}
        {sortedBehaviors.length > 0 && (
          <div className="mt-4">
            <p className="text-xs text-[#9b6a3a] mb-2">📊 今日活动分布</p>
            <div className="flex h-6 rounded-full overflow-hidden bg-white/70 border border-[#f4c985]/50">
              {sortedBehaviors.map(([behavior, pct]) => {
                const colors: Record<string, string> = {
                  sleeping: 'bg-[#8fcf9b]', resting: 'bg-[#9fd1df]',
                  playing: 'bg-[#4a9f75]', walking: 'bg-[#ffbf5e]',
                  eating: 'bg-[#ff9a1f]', pacing: 'bg-[#f56d5f]',
                  grooming: 'bg-[#f6a6b7]',
                };
                return (
                  <div
                    key={behavior}
                    className={`${colors[behavior] || 'bg-[#ddb06d]'} transition-all duration-500`}
                    style={{ width: `${pct}%` }}
                    title={`${behavior}: ${pct}%`}
                  />
                );
              })}
            </div>
            <div className="flex flex-wrap gap-2 mt-2">
              {sortedBehaviors.map(([behavior, pct]) => (
                <span key={behavior} className="text-xs text-[#9b6a3a] flex items-center gap-1">
                  <span>{BEHAVIOR_EMOJI[behavior] || '❓'}</span>
                  <span>{behavior}</span>
                  <span>{pct}%</span>
                </span>
              ))}
            </div>
          </div>
        )}

        {/* 统计数字 */}
        <div className="grid grid-cols-3 gap-3 mt-4 pt-4 border-t border-[#f4c985]/60">
          <div className="text-center">
            <p className="text-2xl font-black text-[#7a3b12]">{todayAlerts}</p>
            <p className="text-xs text-[#9b6a3a]">今日告警</p>
          </div>
          <div className="text-center">
            <p className="text-2xl font-black text-[#7a3b12]">
              {todaySummary?.sleeping || 0}%
            </p>
            <p className="text-xs text-[#9b6a3a]">睡眠占比</p>
          </div>
          <div className="text-center">
            <p className="text-2xl font-black text-[#4a9f75]">
              {anxietyScore < 0.2 ? '😊 良好' : anxietyScore < 0.5 ? '😐 关注' : '😟 警戒'}
            </p>
            <p className="text-xs text-[#9b6a3a]">综合评估</p>
          </div>
        </div>
      </div>
    </div>
  );
}
