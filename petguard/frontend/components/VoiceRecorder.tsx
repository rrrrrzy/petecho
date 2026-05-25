'use client';

import { useState, useRef, useCallback } from 'react';

interface VoiceRecorderProps {
  onRecordingComplete?: (audioBlob: Blob, audioBase64: string) => void;
}

/**
 * 浏览器麦克风录音组件
 * 
 * 用途：
 * 1. 录制主人声纹样本 → 用于音色克隆训练
 * 2. 录制实时安抚语音 → 直接播放给宠物听
 * 
 * 技术：
 * - MediaRecorder API (浏览器原生)
 * - 音频格式: audio/webm;codecs=opus
 * - 转 base64 后可通过 API 上传
 */
export default function VoiceRecorder({ onRecordingComplete }: VoiceRecorderProps) {
  const [recording, setRecording] = useState(false);
  const [recorded, setRecorded] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioBase64, setAudioBase64] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [permission, setPermission] = useState<'prompt' | 'granted' | 'denied'>('prompt');
  
  // 训练状态
  const [training, setTraining] = useState(false);
  const [trainProgress, setTrainProgress] = useState(0);
  const [trainStatus, setTrainStatus] = useState<string>('');
  const [trainJobId, setTrainJobId] = useState<string | null>(null);
  const [trainResult, setTrainResult] = useState<{voice_id: string; audio_base64: string} | null>(null);
  const [trainMode, setTrainMode] = useState<string>('');
  
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // 开始录音
  const startRecording = useCallback(async () => {
    setError(null);
    setRecorded(false);
    setAudioUrl(null);
    setAudioBase64(null);
    
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: {
          sampleRate: 48000,
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        } 
      });
      
      streamRef.current = stream;
      setPermission('granted');
      
      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: MediaRecorder.isTypeSupported('audio/webm;codecs=opus') 
          ? 'audio/webm;codecs=opus' 
          : 'audio/webm',
      });
      
      mediaRecorderRef.current = mediaRecorder;
      chunksRef.current = [];
      
      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };
      
      mediaRecorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mediaRecorder.mimeType });
        const url = URL.createObjectURL(blob);
        setAudioUrl(url);
        setRecorded(true);
        
        // 转 base64
        const reader = new FileReader();
        reader.onloadend = () => {
          const base64 = (reader.result as string).split(',')[1];
          setAudioBase64(base64);
          onRecordingComplete?.(blob, base64);
        };
        reader.readAsDataURL(blob);
        
        // 释放麦克风
        stream.getTracks().forEach(t => t.stop());
        streamRef.current = null;
      };
      
      mediaRecorder.start();
      setRecording(true);
      
      // 计时器
      const startTime = Date.now();
      timerRef.current = setInterval(() => {
        setDuration(Math.round((Date.now() - startTime) / 1000));
      }, 200);
      
    } catch (err: any) {
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setPermission('denied');
        setError('麦克风权限被拒绝。请在浏览器设置中允许访问麦克风。');
      } else if (err.name === 'NotFoundError') {
        setError('未检测到麦克风设备。请连接麦克风后重试。');
      } else {
        setError(`录音失败: ${err.message}`);
      }
    }
  }, [onRecordingComplete]);

  // 停止录音
  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setRecording(false);
  }, []);

  // 播放录音
  const playRecording = useCallback(() => {
    if (audioUrl) {
      const audio = new Audio(audioUrl);
      audio.play().catch(() => {});
    }
  }, [audioUrl]);

  // 重新录制
  const reset = useCallback(() => {
    setRecorded(false);
    setAudioUrl(null);
    setAudioBase64(null);
    setDuration(0);
    setError(null);
    setTraining(false);
    setTrainProgress(0);
    setTrainStatus('');
    setTrainJobId(null);
    setTrainResult(null);
  }, []);

  // 开始训练
  const startTraining = useCallback(async () => {
    if (!audioBase64) return;
    
    setTraining(true);
    setTrainProgress(0);
    setTrainStatus('正在上传声纹样本...');
    
    try {
      // 1. 上传录音 → 启动训练
      const resp = await fetch('/api/voice/train', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audio_base64: audioBase64,
          pet_id: 'demo-cat-001',
          owner_id: 'user-001',
          prompt_text: '豆包乖，爸爸在呢',
        }),
      });
      const data = await resp.json();
      
      if (!data.success) {
        setError(data.error || '训练启动失败');
        setTraining(false);
        return;
      }
      
      setTrainJobId(data.job_id);
      setTrainMode(data.mode || 'demo');
      setTrainStatus(`音色训练已启动 (${data.mode})`);
      
      // 2. 轮询训练进度
      const pollInterval = setInterval(async () => {
        try {
          const statusResp = await fetch(`/api/voice/train/status/${data.job_id}`);
          const statusData = await statusResp.json();
          
          if (!statusData.success) return;
          
          setTrainProgress(statusData.progress || 0);
          
          if (statusData.status === 'completed') {
            clearInterval(pollInterval);
            setTrainProgress(100);
            setTrainStatus('训练完成！');
            
            // 3. 获取训练结果
            const resultResp = await fetch(`/api/voice/train/result/${data.job_id}`);
            const resultData = await resultResp.json();
            
            if (resultData.success && resultData.audio_base64) {
              setTrainResult({
                voice_id: resultData.voice_id,
                audio_base64: resultData.audio_base64,
              });
              // 播放生成的语音
              const audio = new Audio(`data:audio/wav;base64,${resultData.audio_base64}`);
              audio.play().catch(() => {});
            }
            
            setTraining(false);
          } else if (statusData.status === 'failed') {
            clearInterval(pollInterval);
            setTrainStatus('训练失败');
            setError(statusData.error || '未知错误');
            setTraining(false);
          } else {
            setTrainStatus(`训练中... ${Math.round(statusData.progress || 0)}%`);
          }
        } catch (e) {
          // 继续轮询
        }
      }, 1000);
      
    } catch (e: any) {
      setError(`训练请求失败: ${e.message}`);
      setTraining(false);
    }
  }, [audioBase64]);

  return (
    <div className="space-y-3">
      {/* 权限状态 */}
      {permission === 'denied' && (
        <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-sm text-red-300">
          🚫 麦克风权限已拒绝。请在浏览器设置 → 隐私 → 麦克风中允许访问。
        </div>
      )}

      {error && permission !== 'denied' && (
        <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-sm text-red-300">
          ⚠️ {error}
        </div>
      )}

      {/* 录音状态 */}
      {recording ? (
        <div className="p-4 bg-red-500/10 border-2 border-red-500/50 rounded-2xl animate-pulse">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-3 h-3 bg-red-500 rounded-full animate-pulse" />
              <div>
                <p className="text-red-300 font-medium">🔴 正在录音...</p>
                <p className="text-red-400/70 text-xs">
                  已录制 {duration} 秒
                  {duration < 3 ? ' · 还需录制至少 3 秒' : 
                   duration < 10 ? ' · 🟡 基础质量' : 
                   duration < 30 ? ' · 🟢 良好质量' : ' · ⭐ 最佳质量'}
                  {duration >= 3 && ' · 可以停止'}
                </p>
              </div>
            </div>
            <span className="text-3xl animate-pulse">🎙️</span>
          </div>
          
          {/* 录音波形指示器 */}
          <div className="flex items-center justify-center gap-1 mt-3 h-8">
            {Array.from({ length: 20 }).map((_, i) => (
              <div
                key={i}
                className="w-1 bg-red-400 rounded-full animate-pulse"
                style={{
                  height: `${15 + Math.random() * 70}%`,
                  animationDelay: `${i * 0.1}s`,
                  opacity: 0.4 + Math.random() * 0.6,
                }}
              />
            ))}
          </div>
          
          <button
            onClick={stopRecording}
            className="w-full mt-3 py-2 bg-red-600 hover:bg-red-500 text-white text-sm font-medium rounded-xl transition-colors"
          >
            ⏹️ 停止录音
          </button>
        </div>
      ) : recorded ? (
        /* 录音完成 → 训练流程 */
        <div className="space-y-3">
          {/* 录音完成卡片 */}
          <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <span className="text-emerald-400">✅</span>
                <div>
                  <p className="text-emerald-300 font-medium text-sm">声纹样本已录制</p>
                  <p className="text-emerald-400/60 text-xs">
                    时长 {duration} 秒 · 
                    {duration < 3 ? ' ⚠️ 不足' : duration < 10 ? ' 🟡 基础' : duration < 30 ? ' 🟢 良好' : ' ⭐ 优秀'}
                  </p>
                </div>
              </div>
            </div>
            
            {audioUrl && (
              <div className="mb-3">
                <audio controls className="w-full h-8" src={audioUrl} />
              </div>
            )}
            
            <div className="flex gap-2">
              <button onClick={playRecording}
                className="flex-1 py-2 bg-emerald-600/50 hover:bg-emerald-600 text-emerald-200 text-sm rounded-xl">
                ▶️ 试听
              </button>
              <button onClick={reset}
                className="flex-1 py-2 bg-slate-600/50 hover:bg-slate-600 text-slate-300 text-sm rounded-xl">
                🔄 重录
              </button>
            </div>
          </div>

          {/* 训练按钮 + 进度 */}
          {!trainResult ? (
            <div className="p-4 bg-purple-500/10 border border-purple-500/30 rounded-2xl">
              {!training ? (
                <>
                  <p className="text-purple-300 text-sm font-medium mb-2">
                    🧠 开始音色训练
                  </p>
                  <p className="text-xs text-purple-400/60 mb-3">
                    将录制的声音样本发送到 AI 模型进行训练。
                    训练完成后即可用您的声音生成安抚语音。
                  </p>
                  <button
                    onClick={startTraining}
                    className="w-full py-2.5 bg-purple-600 hover:bg-purple-500 text-white text-sm font-medium rounded-xl transition-colors"
                  >
                    🚀 开始训练音色模型
                  </button>
                </>
              ) : (
                <>
                  <p className="text-purple-300 text-sm font-medium mb-2">
                    ⚙️ {trainStatus}
                  </p>
                  {/* 进度条 */}
                  <div className="h-2 bg-slate-700 rounded-full overflow-hidden mb-2">
                    <div
                      className="h-full bg-gradient-to-r from-purple-500 to-pink-500 rounded-full transition-all duration-500"
                      style={{ width: `${trainProgress}%` }}
                    />
                  </div>
                  <p className="text-xs text-purple-400/60 text-right">
                    {Math.round(trainProgress)}%
                  </p>
                  {trainMode && (
                    <p className="text-[10px] text-purple-500 mt-1">
                      训练模式: {trainMode}
                    </p>
                  )}
                </>
              )}
            </div>
          ) : (
            /* 训练完成 */
            <div className="p-4 bg-pink-500/10 border border-pink-500/30 rounded-2xl">
              <div className="flex items-center gap-2 mb-2">
                <span className="text-pink-400 text-lg">🎉</span>
                <div>
                  <p className="text-pink-300 font-medium text-sm">音色训练完成！</p>
                  <p className="text-pink-400/60 text-xs">
                    Voice ID: {trainResult.voice_id.slice(0, 16)}...
                  </p>
                </div>
              </div>
              {trainResult.audio_base64 && (
                <div className="mt-2">
                  <p className="text-xs text-pink-400/60 mb-1">🎵 试听生成的安抚语音:</p>
                  <audio controls className="w-full h-8"
                    src={`data:audio/wav;base64,${trainResult.audio_base64}`} />
                </div>
              )}
              <button onClick={reset}
                className="w-full mt-3 py-2 bg-slate-600/50 hover:bg-slate-600 text-slate-300 text-sm rounded-xl">
                🔄 重新录制与训练
              </button>
            </div>
          )}
        </div>
      ) : (
        /* 初始状态 */
        <div className="p-4 bg-slate-800/50 border border-slate-600/30 rounded-2xl">
          <div className="text-center">
            <button
              onClick={startRecording}
              className="w-16 h-16 bg-indigo-600 hover:bg-indigo-500 rounded-full flex items-center justify-center mx-auto mb-3 transition-all hover:scale-105 active:scale-95 shadow-lg shadow-indigo-500/30"
            >
              <span className="text-2xl">🎙️</span>
            </button>
            <p className="text-slate-300 text-sm font-medium">录制声纹样本</p>
            <p className="text-slate-500 text-xs mt-1">
              点击开始录音，用自然的语气对宠物说话
            </p>
            
            {/* 时长指导 */}
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              {[
                { sec: 3, label: '最低', quality: '🟡 基础', desc: '3秒可克隆' },
                { sec: 10, label: '推荐', quality: '🟢 良好', desc: '音色清晰' },
                { sec: 30, label: '最佳', quality: '⭐ 优秀', desc: '情感丰富' },
              ].map(item => (
                <div key={item.sec} className="bg-slate-700/50 rounded-lg py-2 px-1">
                  <p className="text-lg font-bold text-white">{item.sec}<span className="text-xs text-slate-400">s</span></p>
                  <p className="text-[10px] text-slate-500">{item.label}</p>
                  <p className="text-[10px] text-slate-400">{item.quality}</p>
                </div>
              ))}
            </div>
          </div>
          
          {/* 录音提示 */}
          <div className="mt-3 p-2 bg-slate-700/30 rounded-lg">
            <p className="text-xs text-slate-400">
              💡 <span className="text-slate-300">示例文本：</span>
              "豆包乖，爸爸在呢，安静下来吧~"
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
