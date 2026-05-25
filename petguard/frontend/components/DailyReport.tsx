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
  sleeping: 'bg-[#8fcf9b]', resting: 'bg-[#9fd1df]',
  playing: 'bg-[#4a9f75]', exploring: 'bg-[#ffbf5e]',
  eating: 'bg-[#ff9a1f]', mild_anxiety: 'bg-[#ffd36e]',
  moderate_anxiety: 'bg-[#ff9a1f]', stress: 'bg-[#f56d5f]',
  suspected_discomfort: 'bg-[#f6a6b7]',
};

export default function DailyReport({ report, loading }: DailyReportProps) {
  if (loading) {
    return (
      <div className="text-center py-12">
        <div className="text-4xl mb-3 animate-bounce-gentle">📊</div>
        <p className="text-[#9b6a3a]">正在生成照护日报...</p>
      </div>
    );
  }

  if (!report) {
    return (
      <div className="text-center py-12">
        <p className="text-4xl mb-3">📭</p>
        <p className="text-[#9b6a3a]">暂无日报数据</p>
        <p className="text-xs text-[#b58b62] mt-1">等待 Demo 运行完成后生成</p>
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
          <h3 className="text-lg font-black text-[#7a3b12]">
            {report.report_date} 照护日报 — {report.pet_name}
          </h3>
        </div>
        <p className="text-[#9b6a3a] text-sm leading-relaxed">{overall_assessment}</p>
      </div>

      {/* 数据概览卡片 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: '主导状态', value: STATE_LABELS[summary.dominant_state] || summary.dominant_state, icon: '📌' },
          { label: '告警次数', value: `${summary.total_alerts} 次`, icon: '⚠️', 
            highlight: summary.total_alerts > 0 ? 'text-[#b36a11]' : 'text-[#4a9f75]' },
          { label: '安抚干预', value: `${summary.total_interventions} 次`, icon: '💬' },
          { label: '安抚有效', value: `${summary.effective_interventions}/${summary.total_interventions || 1}`, 
            icon: '✅', highlight: 'text-[#4a9f75]' },
        ].map((card, i) => (
          <div key={i} className="bg-[#fff7df] border border-[#f4c985]/70 rounded-xl p-4 text-center">
            <p className="text-2xl mb-1">{card.icon}</p>
            <p className={`text-lg font-black ${card.highlight || 'text-[#7a3b12]'}`}>{card.value}</p>
            <p className="text-xs text-[#9b6a3a]">{card.label}</p>
          </div>
        ))}
      </div>

      {/* 状态分布条形图 */}
      <div className="glass-card rounded-2xl p-5">
        <h4 className="text-sm font-semibold text-[#7a3b12] mb-4">📊 状态时间分布</h4>
        <div className="space-y-2">
          {Object.entries(summary.state_breakdown || {})
            .sort(([, a], [, b]) => b - a)
            .map(([state, pct]) => (
              <div key={state} className="flex items-center gap-3">
                <span className="text-xs text-[#9b6a3a] w-24 truncate">
                  {STATE_LABELS[state] || state}
                </span>
                <div className="flex-1 h-5 bg-[#fff0cf] border border-[#f4c985]/60 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${BAR_COLORS[state] || 'bg-[#ddb06d]'} transition-all duration-1000 flex items-center justify-end pr-2`}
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
          <h4 className="text-sm font-semibold text-[#7a3b12] mb-3">
            ⚠️ 异常事件记录 ({alert_events.length})
          </h4>
          <div className="space-y-2">
            {alert_events.map((event, i) => (
              <div key={i} className={`
                flex items-center justify-between p-3 rounded-xl
                ${event.resolved ? 'bg-[#ddf4d8] border border-[#91cf9a]' : 'bg-[#ffe1e9] border border-[#f6a6a0]'}
              `}>
                <div className="flex items-center gap-3">
                  <span className="text-lg">{event.resolved ? '✅' : '⚠️'}</span>
                  <div>
                    <p className="text-sm text-[#7a3b12] font-semibold">
                      {event.time} — {STATE_LABELS[event.state] || event.state}
                    </p>
                    <p className="text-xs text-[#9b6a3a]">
                      行为: {event.behavior} · 声音: {event.audio} · 持续 {event.duration_min} 分钟
                    </p>
                  </div>
                </div>
                <span className={`text-xs px-2 py-1 rounded-full ${
                  event.resolved ? 'bg-white/70 text-[#2f7c58]' : 'bg-white/70 text-[#b94235]'
                }`}>
                  {event.resolved ? '已解决' : '待处理'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 无水印说明 */}
      <p className="text-center text-xs text-[#b58b62]">
        🐾 本报告由 宠在声边 PetEcho 智能生成 · 仅供参考，不构成兽医诊断
        {summary.total_alerts === 0 && ' · 🟢 今日状态良好'}
      </p>
    </div>
  );
}
