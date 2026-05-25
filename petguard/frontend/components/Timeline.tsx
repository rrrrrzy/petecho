'use client';

interface TimelineEvent {
  time: number;
  state: string;
  display: string;
  behavior: string;
  audio: string;
  anxiety_score: number;
  alert: string | null;
  intervention: string | null;
}

interface TimelineProps {
  events: TimelineEvent[];
}

const STATE_ICONS: Record<string, string> = {
  sleeping: '💤', resting: '😌', playing: '🎾', exploring: '🔍',
  eating: '🍽', mild_anxiety: '🟡', moderate_anxiety: '🟠',
  stress: '🔴', suspected_discomfort: '⚠️',
};

export default function Timeline({ events }: TimelineProps) {
  const recentEvents = events.slice(-15).reverse();

  return (
    <div className="glass-card rounded-2xl p-4 h-full">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-white flex items-center gap-2">
          <span>📋</span> 行为时间轴
        </h3>
        <span className="text-xs text-slate-500">{events.length} 条记录</span>
      </div>

      {recentEvents.length === 0 ? (
        <div className="text-center py-8 text-slate-500">
          <p className="text-3xl mb-2">📭</p>
          <p className="text-sm">暂无行为记录</p>
          <p className="text-xs mt-1">等待 Demo 启动或摄像头数据...</p>
        </div>
      ) : (
        <div className="space-y-1 max-h-[500px] overflow-y-auto pr-1">
          {recentEvents.map((event, i) => {
            const time = new Date(event.time * 1000);
            const timeStr = time.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
            const isAlert = event.alert !== null;
            const interventionEffect = event.intervention;
            
            return (
              <div 
                key={i}
                className={`
                  relative flex items-start gap-3 p-2.5 rounded-xl transition-all
                  ${isAlert ? 'bg-red-500/10 border border-red-500/20' : 
                    interventionEffect === 'effective' ? 'bg-emerald-500/10 border border-emerald-500/20' :
                    'hover:bg-slate-700/50'}
                `}
              >
                {/* 时间线竖线 */}
                {i < recentEvents.length - 1 && (
                  <div className="absolute left-[1.15rem] top-8 bottom-0 w-px bg-slate-600/50" />
                )}
                
                {/* 图标 */}
                <div className={`
                  w-6 h-6 rounded-full flex items-center justify-center text-sm shrink-0
                  ${isAlert ? 'bg-red-500/30' : 'bg-slate-600/50'}
                `}>
                  {STATE_ICONS[event.state] || '❓'}
                </div>

                {/* 内容 */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-white truncate">
                      {event.display}
                    </span>
                    <span className="text-xs text-slate-500 shrink-0 ml-2">{timeStr}</span>
                  </div>
                  
                  <div className="flex items-center gap-2 mt-1 text-xs text-slate-400">
                    <span>行为: {event.behavior}</span>
                    {event.audio !== 'silent' && (
                      <>
                        <span>·</span>
                        <span>声音: {event.audio}</span>
                      </>
                    )}
                    {event.anxiety_score > 0.2 && (
                      <>
                        <span>·</span>
                        <span className={event.anxiety_score > 0.5 ? 'text-amber-400' : 'text-yellow-400'}>
                          焦虑 {Math.round(event.anxiety_score * 100)}%
                        </span>
                      </>
                    )}
                  </div>

                  {/* 干预效果标记 */}
                  {interventionEffect === 'effective' && (
                    <span className="inline-block mt-1 px-2 py-0.5 bg-emerald-500/20 text-emerald-300 text-xs rounded-full">
                      ✅ 安抚有效
                    </span>
                  )}
                  {interventionEffect === 'ineffective' && (
                    <span className="inline-block mt-1 px-2 py-0.5 bg-red-500/20 text-red-300 text-xs rounded-full">
                      ⚠️ 安抚无效
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
