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
        <h3 className="text-lg font-black text-[#7a3b12] flex items-center gap-2">
          <span>📋</span> 行为时间轴
        </h3>
        <span className="text-xs text-[#b58b62]">{events.length} 条记录</span>
      </div>

      {recentEvents.length === 0 ? (
        <div className="text-center py-8 text-[#b58b62]">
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
                  ${isAlert ? 'bg-[#ffe1e9] border border-[#f6a6a0]' : 
                    interventionEffect === 'effective' ? 'bg-[#ddf4d8] border border-[#91cf9a]' :
                    'hover:bg-[#fff7df]'}
                `}
              >
                {/* 时间线竖线 */}
                {i < recentEvents.length - 1 && (
                  <div className="absolute left-[1.15rem] top-8 bottom-0 w-px bg-[#f4c985]/70" />
                )}
                
                {/* 图标 */}
                <div className={`
                  w-6 h-6 rounded-full flex items-center justify-center text-sm shrink-0
                  ${isAlert ? 'bg-[#f56d5f]/20' : 'bg-[#fff0cf] border border-[#f4c985]'}
                `}>
                  {STATE_ICONS[event.state] || '❓'}
                </div>

                {/* 内容 */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-[#7a3b12] truncate">
                      {event.display}
                    </span>
                    <span className="text-xs text-[#b58b62] shrink-0 ml-2">{timeStr}</span>
                  </div>
                  
                  <div className="flex items-center gap-2 mt-1 text-xs text-[#9b6a3a]">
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
                        <span className={event.anxiety_score > 0.5 ? 'text-[#b36a11]' : 'text-[#ff9a1f]'}>
                          焦虑 {Math.round(event.anxiety_score * 100)}%
                        </span>
                      </>
                    )}
                  </div>

                  {/* 干预效果标记 */}
                  {interventionEffect === 'effective' && (
                    <span className="inline-block mt-1 px-2 py-0.5 bg-[#ddf4d8] text-[#2f7c58] text-xs rounded-full">
                      ✅ 安抚有效
                    </span>
                  )}
                  {interventionEffect === 'ineffective' && (
                    <span className="inline-block mt-1 px-2 py-0.5 bg-[#ffe1e9] text-[#b94235] text-xs rounded-full">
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
