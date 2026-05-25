'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import PetStatusCard from '@/components/PetStatusCard';
import Timeline from '@/components/Timeline';
import AlertBanner from '@/components/AlertBanner';
import VoicePanel from '@/components/VoicePanel';
import { createWSClient } from '@/lib/websocket';

const PET_ID = 'demo-cat-001';
const PET_NAME = '豆包';

interface PetState {
  timestamp: number;
  state: string;
  state_display: string;
  alert_level: string;
  anxiety_score: number;
  today_summary: Record<string, number>;
  today_alerts: number;
  today_interventions: number;
  recent_events: Array<{
    time: number;
    state: string;
    display: string;
    behavior: string;
    audio: string;
    anxiety_score: number;
    alert: string | null;
    intervention: string | null;
  }>;
  can_intervene: boolean;
  last_intervention: { type: string; effect: string } | null;
}

export default function OwnerDashboard() {
  const [petState, setPetState] = useState<PetState | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [alertActive, setAlertActive] = useState(false);
  const [alertData, setAlertData] = useState<any>(null);
  const [showIntervention, setShowIntervention] = useState(false);
  const [interventionResult, setInterventionResult] = useState<string | null>(null);
  const wsRef = useRef<ReturnType<typeof createWSClient> | null>(null);
  const alertAudioRef = useRef<HTMLAudioElement | null>(null);

  // 初始化 WebSocket
  useEffect(() => {
    const client = createWSClient();
    wsRef.current = client;

    client.on('connected', (msg) => {
      setWsConnected(true);
      if (msg.current_state) {
        setPetState(msg.current_state);
      }
    });

    client.on('state_update', (msg) => {
      setPetState(prev => ({ ...prev, ...msg.data }));
      // 检查安抚效果
      const lastEvent = msg.data?.recent_events?.[msg.data.recent_events.length - 1];
      if (lastEvent?.intervention === 'effective') {
        setInterventionResult('effective');
        setAlertActive(false);
        setTimeout(() => setInterventionResult(null), 5000);
      }
    });

    client.on('alert', (msg) => {
      setAlertActive(true);
      setAlertData(msg.data);
      // 播放告警音效
      if (msg.data.level === 'critical') {
        try { alertAudioRef.current?.play(); } catch (e) {}
      }
      // 10秒后自动收起（如果已被处理）
      setTimeout(() => {
        setAlertActive(prev => {
          // 如果安抚已生效，自动清除
          return interventionResult === 'effective' ? false : prev;
        });
      }, 15000);
    });

    client.on('intervention_started', (msg) => {
      setShowIntervention(true);
      setTimeout(() => setShowIntervention(false), 3000);
    });

    client.connect(PET_ID);

    return () => {
      client.disconnect();
    };
  }, []);

  // 定期通过 REST 拉取快照作为 fallback
  useEffect(() => {
    const fetchSnapshot = async () => {
      try {
        const res = await fetch(`/api/snapshot/${PET_ID}?pet_name=${PET_NAME}`);
        if (res.ok) {
          const data = await res.json();
          setPetState(data);
          setWsConnected(true);
        }
      } catch (e) {
        // WebSocket 优先，REST 是后备
      }
    };

    fetchSnapshot();
    const interval = setInterval(fetchSnapshot, 5000);
    return () => clearInterval(interval);
  }, []);

  // 安抚处理
  const handleIntervene = useCallback(async (type: string) => {
    try {
      setShowIntervention(true);
      
      // 专属声音安抚 → 调用小米 MiMo 语音合成 API
      if (type === 'ai_voice') {
        const customText = (document.querySelector('#comfort-text') as HTMLInputElement)?.value || '';
        const resp = await fetch('/api/voice/comfort', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            pet_id: PET_ID,
            pet_name: PET_NAME,
            anxiety_level: petState?.anxiety_score && petState.anxiety_score > 0.5 ? 'moderate' : 'mild',
            custom_text: customText || undefined,
          }),
        });
        const data = await resp.json();
        if (data.success && data.audio_base64) {
          // 播放生成的安抚语音
          const audio = new Audio(`data:audio/mp3;base64,${data.audio_base64}`);
          audio.play().catch(() => {});
        }
      } else {
        await fetch(`/api/intervene/${PET_ID}?intervention_type=${type}`, { method: 'POST' });
      }
      
      // 模拟安抚效果检测
      setTimeout(() => {
        setInterventionResult('checking');
        setTimeout(() => {
          setInterventionResult('effective');
          setAlertActive(false);
          setTimeout(() => setInterventionResult(null), 5000);
        }, 3000);
      }, 5000);
    } catch (e) {
      console.error('安抚请求失败:', e);
    }
  }, [petState]);

  // 关闭告警
  const dismissAlert = () => {
    setAlertActive(false);
  };

  if (!petState) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="text-6xl mb-4 animate-bounce-gentle">🐾</div>
          <h2 className="text-xl text-[#7a3b12] font-bold mb-2">正在连接 宠在声边 PetEcho...</h2>
          <p className="text-sm text-[#9b6a3a]">请确保后端服务已启动</p>
          <div className="mt-4 flex justify-center gap-1">
            {[0, 1, 2].map(i => (
              <div key={i} className="w-2 h-2 bg-[#ff9a1f] rounded-full animate-pulse"
                   style={{ animationDelay: `${i * 0.2}s` }} />
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-6">
      {/* 告警横幅 */}
      <AlertBanner 
        active={alertActive} 
        data={alertData} 
        onDismiss={dismissAlert}
        onIntervene={() => handleIntervene('owner_voice')}
      />

      {/* 安抚进行中提示 */}
      {showIntervention && (
        <div className="mb-4 p-3 bg-[#fff0cf] border border-[#f4c985] rounded-xl flex items-center gap-3 animate-pulse shadow-[0_12px_30px_rgba(154,86,23,0.10)]">
          <span className="text-2xl">📢</span>
          <div>
            <p className="text-[#7a3b12] font-semibold">正在播放主人安抚语音...</p>
            <p className="text-xs text-[#9b6a3a]">「豆包乖，爸爸很快就回来啦~」</p>
          </div>
        </div>
      )}

      {/* 安抚有效提示 */}
      {interventionResult === 'effective' && (
        <div className="mb-4 p-3 bg-[#ddf4d8] border border-[#91cf9a] rounded-xl flex items-center gap-3 shadow-[0_12px_30px_rgba(74,159,117,0.12)]">
          <span className="text-2xl">✅</span>
          <div>
            <p className="text-[#2f7c58] font-semibold">安抚有效！</p>
            <p className="text-xs text-[#4a9f75]">豆包听到主人声音后逐渐平静下来</p>
          </div>
        </div>
      )}

      {/* 主布局：左大卡片 + 右时间轴 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 左列：状态卡片 + 安抚面板 */}
        <div className="lg:col-span-2 space-y-6">
          <PetStatusCard 
            petName={PET_NAME}
            state={petState.state}
            stateDisplay={petState.state_display}
            alertLevel={petState.alert_level}
            anxietyScore={petState.anxiety_score}
            todaySummary={petState.today_summary}
            todayAlerts={petState.today_alerts}
            connected={wsConnected}
          />

          <VoicePanel 
            canIntervene={petState.can_intervene}
            onIntervene={handleIntervene}
            lastIntervention={petState.last_intervention}
            interventionResult={interventionResult}
          />
        </div>

        {/* 右列：时间轴 */}
        <div className="lg:col-span-1">
          <Timeline events={petState.recent_events || []} />
        </div>
      </div>

      {/* 隐藏的告警音效 */}
      <audio ref={alertAudioRef} src="/alert.mp3" preload="auto" />
    </div>
  );
}
