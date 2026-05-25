'use client';

interface AlertBannerProps {
  active: boolean;
  data: {
    level: string;
    state: string;
    anxiety_score: number;
    reasoning: string;
    duration_min: number;
  } | null;
  onDismiss: () => void;
  onIntervene: () => void;
}

const LEVEL_STYLES: Record<string, { bg: string; border: string; icon: string; title: string }> = {
  warning: {
    bg: 'bg-amber-500/10', border: 'border-amber-500/50',
    icon: '🟠', title: '中度关注 — 宠物可能处于焦虑状态'
  },
  critical: {
    bg: 'bg-red-500/10', border: 'border-red-500/50',
    icon: '🔴', title: '紧急告警 — 宠物出现异常行为，请立即关注'
  },
};

export default function AlertBanner({ active, data, onDismiss, onIntervene }: AlertBannerProps) {
  if (!active || !data) return null;

  const style = LEVEL_STYLES[data.level] || LEVEL_STYLES.warning;

  return (
    <div className={`
      mb-4 p-4 rounded-2xl border-2 animate-shake
      ${style.bg} ${style.border}
    `}>
      <div className="flex items-start gap-4">
        {/* 图标 */}
        <div className="text-3xl shrink-0 animate-bounce-gentle">
          {style.icon}
        </div>

        {/* 内容 */}
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-1">
            <h3 className="text-lg font-bold text-white">{style.title}</h3>
            <span className="text-xs text-slate-400">
              已持续 {data.duration_min.toFixed(1)} 分钟
            </span>
          </div>
          
          <p className="text-sm text-slate-300 mb-3">{data.reasoning}</p>

          {/* 焦虑指标 */}
          <div className="flex items-center gap-4 text-sm">
            <div className="flex items-center gap-1">
              <span className="text-slate-400">焦虑指数:</span>
              <span className={`font-bold ${
                data.anxiety_score > 0.7 ? 'text-red-400' : 'text-amber-400'
              }`}>
                {Math.round(data.anxiety_score * 100)}%
              </span>
            </div>
            <div className="flex items-center gap-1">
              <span className="text-slate-400">当前状态:</span>
              <span className="text-white font-medium">{data.state}</span>
            </div>
          </div>
        </div>

        {/* 操作按钮 */}
        <div className="flex flex-col gap-2 shrink-0">
          <button
            onClick={onIntervene}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium rounded-xl transition-colors"
          >
            🎙️ 语音安抚
          </button>
          <button
            onClick={onDismiss}
            className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-slate-300 text-sm rounded-xl transition-colors"
          >
            已知晓
          </button>
        </div>
      </div>
    </div>
  );
}
