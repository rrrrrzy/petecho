'use client';

interface DailyReportProps {
  report: {
    report_date: string;
    pet_name: string;
    summary: {
      dominant_state: string;
      state_breakdown: Record<string, number>;
      total_alerts: number;
      total_interventions: number;
      effective_interventions: number;
    };
    alert_events: Array<{
      time: string;
      state: string;
      behavior: string;
      audio: string;
      duration_min: number;
      resolved: boolean;
    }>;
    overall_assessment: string;
  } | null;
  loading: boolean;
}

const STATE_LABELS: Record<string, string> = {
  sleeping: '💤 睡眠', resting: '😌 休息', playing: '🎾 玩耍',
  exploring: '🔍 探索', eating: '🍽 进食', mild_anxiety: '🟡 轻度焦虑',
  moderate_anxiety: '🟠 中度焦虑', stress: '🔴 应激', suspected_discomfort: '⚠️ 疑似不适',
};

const BAR_COLORS: Record<string, string> = {
  sleeping: 'bg-indigo-400', resting: 'bg-cyan-400',
  playing: 'bg-emerald-400', exploring: 'bg-violet-400',
  eating: 'bg-amber-400', mild_anxiety: 'bg-yellow-400',
  moderate_anxiety: 'bg-orange-400', stress: 'bg-red-400',
  suspected_discomfort: 'bg-pink-400',
};

export default function DailyReport({ report, loading }: DailyReportProps) {
  if (loading) {
    return (
      <div className="text-center py-12">
        <div className="text-4xl mb-3 animate-bounce-gentle">📊</div>
        <p className="text-slate-400">正在生成照护日报...</p>
      </div>
    );
  }

  if (!report) {
    return (
      <div className="text-center py-12">
        <p className="text-4xl mb-3">📭</p>
        <p className="text-slate-400">暂无日报数据</p>
        <p className="text-xs text-slate-600 mt-1">等待 Demo 运行完成后生成</p>
      </div>
    );
  }

  const { summary, alert_events, overall_assessment } = report;

  return (
    <div className="space-y-6">
      {/* 总体评估 */}
      <div className="glass-card rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-3">
          <span className="text-xl">📋</span>
          <h3 className="text-lg font-semibold text-white">
            {report.report_date} 照护日报 — {report.pet_name}
          </h3>
        </div>
        <p className="text-slate-300 text-sm leading-relaxed">{overall_assessment}</p>
      </div>

      {/* 数据概览卡片 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: '主导状态', value: STATE_LABELS[summary.dominant_state] || summary.dominant_state, icon: '📌' },
          { label: '告警次数', value: `${summary.total_alerts} 次`, icon: '⚠️', 
            highlight: summary.total_alerts > 0 ? 'text-amber-400' : 'text-emerald-400' },
          { label: '安抚干预', value: `${summary.total_interventions} 次`, icon: '💬' },
          { label: '安抚有效', value: `${summary.effective_interventions}/${summary.total_interventions || 1}`, 
            icon: '✅', highlight: 'text-emerald-400' },
        ].map((card, i) => (
          <div key={i} className="bg-slate-800/50 rounded-xl p-4 text-center">
            <p className="text-2xl mb-1">{card.icon}</p>
            <p className={`text-lg font-bold ${card.highlight || 'text-white'}`}>{card.value}</p>
            <p className="text-xs text-slate-500">{card.label}</p>
          </div>
        ))}
      </div>

      {/* 状态分布条形图 */}
      <div className="glass-card rounded-2xl p-5">
        <h4 className="text-sm font-medium text-slate-300 mb-4">📊 状态时间分布</h4>
        <div className="space-y-2">
          {Object.entries(summary.state_breakdown || {})
            .sort(([, a], [, b]) => b - a)
            .map(([state, pct]) => (
              <div key={state} className="flex items-center gap-3">
                <span className="text-xs text-slate-400 w-24 truncate">
                  {STATE_LABELS[state] || state}
                </span>
                <div className="flex-1 h-5 bg-slate-700 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${BAR_COLORS[state] || 'bg-slate-500'} transition-all duration-1000 flex items-center justify-end pr-2`}
                    style={{ width: `${Math.max(2, pct)}%` }}
                  >
                    {pct > 10 && (
                      <span className="text-xs text-white font-medium">{pct}%</span>
                    )}
                  </div>
                </div>
              </div>
            ))}
        </div>
      </div>

      {/* 异常事件列表 */}
      {alert_events.length > 0 && (
        <div className="glass-card rounded-2xl p-5">
          <h4 className="text-sm font-medium text-slate-300 mb-3">
            ⚠️ 异常事件记录 ({alert_events.length})
          </h4>
          <div className="space-y-2">
            {alert_events.map((event, i) => (
              <div key={i} className={`
                flex items-center justify-between p-3 rounded-xl
                ${event.resolved ? 'bg-emerald-500/5 border border-emerald-500/20' : 'bg-red-500/5 border border-red-500/20'}
              `}>
                <div className="flex items-center gap-3">
                  <span className="text-lg">{event.resolved ? '✅' : '⚠️'}</span>
                  <div>
                    <p className="text-sm text-white">
                      {event.time} — {STATE_LABELS[event.state] || event.state}
                    </p>
                    <p className="text-xs text-slate-400">
                      行为: {event.behavior} · 声音: {event.audio} · 持续 {event.duration_min} 分钟
                    </p>
                  </div>
                </div>
                <span className={`text-xs px-2 py-1 rounded-full ${
                  event.resolved ? 'bg-emerald-500/20 text-emerald-300' : 'bg-red-500/20 text-red-300'
                }`}>
                  {event.resolved ? '已解决' : '待处理'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 无水印说明 */}
      <p className="text-center text-xs text-slate-600">
        🤖 本报告由 PetGuard AI 自动生成 · 仅供参考，不构成兽医诊断
        {summary.total_alerts === 0 && ' · 🟢 今日状态良好'}
      </p>
    </div>
  );
}
