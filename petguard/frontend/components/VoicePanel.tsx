'use client';

import { useState } from 'react';
import VoiceRecorder from './VoiceRecorder';

interface VoicePanelProps {
  canIntervene: boolean;
  onIntervene: (type: string) => void;
  lastIntervention: { type: string; effect: string } | null;
  interventionResult: string | null;
}

const VOICE_OPTIONS = [
  {
    id: 'owner_voice',
    icon: '🎙️',
    title: '主人实时语音',
    desc: '录制一段语音，通过摄像头播放',
    color: 'from-[#ff9a1f] to-[#f56d5f]',
    available: true,
  },
  {
    id: 'ai_voice',
    icon: '💗',
    title: '专属声音安抚',
    desc: '用训练好的主人音色生成安抚语音',
    color: 'from-[#f56d5f] to-[#ff9a1f]',
    available: true,
    note: '需要提前完成声纹录制',
  },
  {
    id: 'preset_audio',
    icon: '🎵',
    title: '预设安抚音频',
    desc: '播放系统预设的舒缓音频',
    color: 'from-[#4a9f75] to-[#7ecb96]',
    available: true,
  },
];

export default function VoicePanel({ 
  canIntervene, onIntervene, lastIntervention, interventionResult 
}: VoicePanelProps) {
  const [selectedType, setSelectedType] = useState<string | null>(null);
  const [customMessage, setCustomMessage] = useState('豆包乖，爸爸很快就回来啦~');

  const isProcessing = interventionResult === 'checking';

  return (
    <div className="glass-card rounded-2xl p-5">
      <h3 className="text-lg font-black text-[#7a3b12] mb-4 flex items-center gap-2">
        <span>💬</span> 远程安抚
        {!canIntervene && (
          <span className="text-xs text-[#b58b62] font-normal ml-2">
            (当前无需安抚)
          </span>
        )}
      </h3>

      {!canIntervene && !isProcessing && interventionResult !== 'effective' ? (
        <div className="text-center py-6">
          <p className="text-4xl mb-2">😊</p>
          <p className="text-[#4a9f75] text-sm font-semibold">豆包状态良好，无需安抚</p>
          <p className="text-[#9b6a3a] text-xs mt-1">系统会在需要时自动提醒您</p>
        </div>
      ) : isProcessing ? (
        <div className="text-center py-6">
          <div className="text-4xl mb-2 animate-pulse">📢</div>
          <p className="text-[#f56d5f] text-sm font-semibold">正在播放安抚语音...</p>
          <p className="text-[#9b6a3a] text-xs mt-1">检测安抚效果中...</p>
          <div className="mt-3 flex justify-center gap-1">
            {[0, 1, 2].map(i => (
              <div key={i} className="w-1.5 h-1.5 bg-[#ff9a1f] rounded-full animate-pulse"
                   style={{ animationDelay: `${i * 0.2}s` }} />
            ))}
          </div>
        </div>
      ) : interventionResult === 'effective' ? (
        <div className="text-center py-6">
          <p className="text-4xl mb-2">✅</p>
          <p className="text-[#4a9f75] text-sm font-semibold">安抚成功！</p>
          <p className="text-[#9b6a3a] text-xs mt-1">豆包已回归平静状态</p>
        </div>
      ) : (
        <>
          {/* 安抚方式选项 */}
          <div className="space-y-3 mb-4">
            {VOICE_OPTIONS.map(option => (
              <button
                key={option.id}
                onClick={() => setSelectedType(option.id)}
                disabled={!option.available}
                className={`
                  w-full p-3 rounded-xl text-left transition-all
                  ${selectedType === option.id 
                    ? 'bg-gradient-to-r ' + option.color + ' text-white ring-2 ring-white/30' 
                    : 'bg-[#fff7df] hover:bg-[#fff0cf] text-[#7a3b12] border border-[#f4c985]/60'}
                  ${!option.available ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
                `}
              >
                <div className="flex items-center gap-3">
                  <span className="text-xl">{option.icon}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium">{option.title}</p>
                    <p className="text-xs opacity-70 truncate">{option.desc}</p>
                  </div>
                  {selectedType === option.id && (
                    <span className="text-lg">✓</span>
                  )}
                </div>
                {option.note && (
                  <p className="text-xs opacity-60 mt-1 ml-9">💡 {option.note}</p>
                )}
              </button>
            ))}
          </div>

          {/* 自定义语音内容 */}
          {(selectedType === 'owner_voice' || selectedType === 'ai_voice') && (
            <div className="mb-4">
              <label className="text-xs text-[#9b6a3a] mb-1 block">
                {selectedType === 'ai_voice' ? '💗 专属声音文本（将用您的声音合成播放）' : '🎙️ 安抚语音内容'}
              </label>
              <input
                id="comfort-text"
                type="text"
                value={customMessage}
                onChange={(e) => setCustomMessage(e.target.value)}
                className="w-full bg-white text-[#7a3b12] text-sm rounded-lg px-3 py-2 border border-[#f4c985] focus:border-[#ff9a1f] focus:outline-none"
                placeholder="输入想对宠物说的话..."
              />
              {selectedType === 'ai_voice' && (
                <p className="text-xs text-[#b36a11] mt-1">
                  ⚡ 由 Xiaomi MiMo Speech Synthesis v2.5 驱动 · 需要提前注册音色
                </p>
              )}
            </div>
          )}

          {/* 发送按钮 */}
          <button
            onClick={() => selectedType && onIntervene(selectedType)}
            disabled={!selectedType}
            className={`
              w-full py-3 rounded-xl text-sm font-medium transition-all
              ${selectedType 
                ? 'brand-button cursor-pointer' 
                : 'bg-[#ead8bb] text-[#b58b62] cursor-not-allowed'}
            `}
          >
            {selectedType ? '📢 立即安抚' : '↑ 请先选择安抚方式'}
          </button>

          {/* 上次安抚记录 */}
          {lastIntervention && (
            <div className="mt-3 pt-3 border-t border-[#f4c985]/70">
              <p className="text-xs text-[#9b6a3a]">
                上次安抚: {lastIntervention.type === 'owner_voice' ? '主人语音' : 
                          lastIntervention.type === 'ai_voice' ? '专属声音' : '预设音频'}
                {lastIntervention.effect === 'effective' ? ' ✅ 有效' : 
                 lastIntervention.effect === 'ineffective' ? ' ⚠️ 无效' : ' ⏳ 进行中'}
              </p>
            </div>
          )}
        </>
      )}

      {/* ── 声纹录制区 ── */}
      <div className="mt-6 pt-4 border-t border-[#f4c985]/70">
        <div className="flex items-center gap-2 mb-3">
          <span className="text-base">🎤</span>
          <h4 className="text-sm font-semibold text-[#7a3b12]">声纹录制</h4>
          <span className="text-[10px] px-1.5 py-0.5 bg-[#ffe1e9] text-[#b94235] rounded-full">
            音色克隆
          </span>
        </div>
        <p className="text-xs text-[#9b6a3a] mb-3">
          录制您的声音样本，用于训练专属音色模型。训练完成后即可用您的声音生成安抚语音。
        </p>
        <VoiceRecorder />
      </div>
    </div>
  );
}
