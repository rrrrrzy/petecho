"""
音色训练引擎 — Voice Training Pipeline

完整流程:
  1. 前端录音 → base64 WAV
  2. POST /api/voice/train → 上传音频
  3. 后端保存样本 → 启动训练任务
  4. 训练完成 → 获取 voice_id
  5. 后续 TTS 调用使用 voice_id

训练后端:
  - 优先: CosyVoice (本地 GPU 推理, zero-shot 克隆)
  - 降级: MiMo TTS (默认音色, 无克隆)
  - Demo: 模拟训练进度 (展示用)
"""

import os
import time
import json
import base64
import hashlib
import uuid
import subprocess
import threading
from typing import Optional, Dict
from dataclasses import dataclass, field


# ═══════════════════════════════════════════════════════════
# 配置
# ═══════════════════════════════════════════════════════════

VOICE_SAMPLES_DIR = os.environ.get("VOICE_SAMPLES_DIR", "/tmp/petguard/voices")
VOICE_OUTPUT_DIR = os.environ.get("VOICE_OUTPUT_DIR", "/tmp/petguard/output")
COSYVOICE_DIR = os.environ.get("COSYVOICE_DIR", "/root/CosyVoice-main")

# 训练配置
TRAINING_SIMULATION_SEC = 8   # Demo 模拟训练时间（秒）
TRAINING_REAL_TIMEOUT = 120   # 真实训练超时（秒）


@dataclass 
class TrainingJob:
    """训练任务"""
    job_id: str
    owner_id: str
    pet_id: str
    status: str = "pending"        # pending / uploading / training / completed / failed
    progress: float = 0.0          # 0-100
    voice_id: str = ""
    prompt_text: str = ""          # 用户在录音中说的话
    audio_path: str = ""           # 保存的音频文件路径
    created_at: float = field(default_factory=time.time)
    completed_at: float = 0.0
    error: str = ""
    
    # 训练产出的音频（安抚语音生成结果）
    output_audio_base64: str = ""
    output_audio_format: str = "wav"


class VoiceTrainer:
    """
    音色训练器
    
    三种模式:
    1. cosyvoice — 真实零样本克隆（需要 GPU + CosyVoice 模型）
    2. mimo — 调用 MiMo TTS API（默认音色，无克隆）
    3. demo  — 模拟训练进度（展示 UI 流程）
    """
    
    def __init__(self):
        self._jobs: Dict[str, TrainingJob] = {}
        self._mode = self._detect_mode()
        os.makedirs(VOICE_SAMPLES_DIR, exist_ok=True)
        os.makedirs(VOICE_OUTPUT_DIR, exist_ok=True)
    
    def _detect_mode(self) -> str:
        """检测可用的训练后端"""
        # 检查 CosyVoice
        cosyvoice_model = os.path.join(COSYVOICE_DIR, "pretrained_models", "CosyVoice-300M")
        if os.path.isdir(cosyvoice_model):
            return "cosyvoice"
        
        # 检查 MiMo API
        from mimo_voice import MIMO_API_KEY
        if MIMO_API_KEY and MIMO_API_KEY != "your-api-key-here":
            return "mimo"
        
        return "demo"
    
    @property
    def mode(self) -> str:
        return self._mode
    
    # ═══════════════════════════════════════════════════════
    # 上传 + 启动训练
    # ═══════════════════════════════════════════════════════
    
    def start_training(
        self,
        audio_base64: str,
        owner_id: str,
        pet_id: str,
        prompt_text: str = "豆包乖，爸爸在呢",
    ) -> dict:
        """
        开始音色训练
        
        流程:
        1. 解码 base64 → 保存 WAV 文件
        2. 启动训练任务
        3. 返回 job_id 供前端轮询
        """
        job_id = f"train_{uuid.uuid4().hex[:12]}"
        
        # 保存音频样本
        try:
            audio_bytes = base64.b64decode(audio_base64)
        except Exception as e:
            return {"success": False, "error": f"音频解码失败: {e}"}
        
        audio_path = os.path.join(VOICE_SAMPLES_DIR, f"{job_id}.wav")
        with open(audio_path, "wb") as f:
            f.write(audio_bytes)
        
        job = TrainingJob(
            job_id=job_id,
            owner_id=owner_id,
            pet_id=pet_id,
            status="training",
            prompt_text=prompt_text,
            audio_path=audio_path,
        )
        self._jobs[job_id] = job
        
        # 异步启动训练
        if self._mode == "cosyvoice":
            threading.Thread(target=self._train_cosyvoice, args=(job,), daemon=True).start()
        elif self._mode == "mimo":
            threading.Thread(target=self._train_mimo, args=(job,), daemon=True).start()
        else:
            threading.Thread(target=self._train_demo, args=(job,), daemon=True).start()
        
        return {
            "success": True,
            "job_id": job_id,
            "status": "training",
            "mode": self._mode,
            "message": f"音色训练已启动 (模式: {self._mode})",
        }
    
    # ═══════════════════════════════════════════════════════
    # 训练实现: CosyVoice (零样本克隆)
    # ═══════════════════════════════════════════════════════
    
    def _train_cosyvoice(self, job: TrainingJob):
        """使用 CosyVoice 进行零样本音色克隆"""
        try:
            job.progress = 20
            
            # 加载 CosyVoice 模型
            script = f"""
import sys
sys.path.insert(0, '{COSYVOICE_DIR}')
sys.path.insert(0, '{COSYVOICE_DIR}/third_party/Matcha-TTS')
from cosyvoice.cli.cosyvoice import AutoModel
import torchaudio

# 加载模型
cosyvoice = AutoModel(model_dir='{COSYVOICE_DIR}/pretrained_models/CosyVoice-300M')

# 零样本推理 — 用录制的声音克隆
result = list(cosyvoice.inference_zero_shot(
    '豆包乖，爸爸很快就回来啦',
    '{job.prompt_text}',
    '{job.audio_path}',
))

# 保存生成的语音
if result:
    output_path = '{VOICE_OUTPUT_DIR}/{job.job_id}_output.wav'
    torchaudio.save(output_path, result[0]['tts_speech'], cosyvoice.sample_rate)
    print(f'SUCCESS:{output_path}')
else:
    print('FAILED:no output from CosyVoice')
"""
            job.progress = 40
            
            # 执行 CosyVoice
            result = subprocess.run(
                ["python3", "-c", script],
                capture_output=True, text=True, timeout=TRAINING_REAL_TIMEOUT,
                cwd=COSYVOICE_DIR,
            )
            
            job.progress = 80
            
            if "SUCCESS:" in result.stdout:
                output_path = result.stdout.split("SUCCESS:")[1].strip()
                with open(output_path, "rb") as f:
                    job.output_audio_base64 = base64.b64encode(f.read()).decode("utf-8")
                job.output_audio_format = "wav"
                job.voice_id = f"cosy_{job.job_id}"
                job.status = "completed"
                job.progress = 100
            else:
                job.status = "failed"
                job.error = f"CosyVoice 推理失败: {result.stderr[:200]}"
                
        except subprocess.TimeoutExpired:
            job.status = "failed"
            job.error = "CosyVoice 训练超时"
        except Exception as e:
            job.status = "failed"
            job.error = str(e)
        finally:
            job.completed_at = time.time()
    
    # ═══════════════════════════════════════════════════════
    # 训练实现: MiMo (目前仅用默认音色)
    # ═══════════════════════════════════════════════════════
    
    def _train_mimo(self, job: TrainingJob):
        """MiMo 模式: 🔥 用录制的声音进行真实音色克隆"""
        from mimo_voice import get_voice_client
        
        try:
            job.progress = 20
            
            # 读取录制的音频 → base64
            with open(job.audio_path, "rb") as f:
                audio_base64 = base64.b64encode(f.read()).decode("utf-8")
            
            job.progress = 40
            
            # 🔥 调用 MiMo voiceclone — 用真实声纹克隆
            voice = get_voice_client()
            result = voice.comfort_speech(
                pet_name="豆包",
                anxiety_level="moderate",
                custom_text="豆包乖，爸爸很快就回来啦",
                reference_audio=audio_base64,
                reference_text=job.prompt_text,
            )
            
            job.progress = 80
            
            if result.get("success"):
                job.output_audio_base64 = result["audio_base64"]
                job.output_audio_format = result.get("audio_format", "wav")
                job.voice_id = f"mimo_cloned_{job.job_id}"
                job.status = "completed"
                job.progress = 100
            else:
                job.status = "failed"
                job.error = result.get("error", "MiMo 克隆失败")
        except Exception as e:
            job.status = "failed"
            job.error = str(e)
        finally:
            job.completed_at = time.time()
    
    # ═══════════════════════════════════════════════════════
    # 训练实现: Demo 模拟
    # ═══════════════════════════════════════════════════════
    
    def _train_demo(self, job: TrainingJob):
        """Demo 模式: 显示训练进度 + 尝试真实克隆"""
        steps = [
            (20, "分析声纹特征..."),
            (40, "提取音色参数..."),
            (60, "构建声音模型..."),
            (80, "优化合成质量..."),
            (95, "生成安抚语音..."),
        ]
        
        for progress, msg in steps:
            time.sleep(TRAINING_SIMULATION_SEC / len(steps))
            job.progress = progress
        
        # 尝试真实克隆（MiMo voiceclone）
        try:
            from mimo_voice import get_voice_client
            voice = get_voice_client()
            if voice.is_configured:
                with open(job.audio_path, "rb") as f:
                    audio_base64 = base64.b64encode(f.read()).decode("utf-8")
                result = voice.comfort_speech(
                    pet_name="豆包",
                    anxiety_level="moderate",
                    custom_text="豆包乖，爸爸很快就回来啦",
                    reference_audio=audio_base64,
                    reference_text=job.prompt_text,
                )
                if result.get("success"):
                    job.output_audio_base64 = result["audio_base64"]
                    job.output_audio_format = result.get("audio_format", "wav")
                    job.voice_id = f"cloned_{job.job_id}"
        except:
            pass
        
        if not job.voice_id:
            job.voice_id = f"demo_{job.job_id}"
        job.status = "completed"
        job.progress = 100
        job.completed_at = time.time()
    
    # ═══════════════════════════════════════════════════════
    # 查询训练状态
    # ═══════════════════════════════════════════════════════
    
    def get_job_status(self, job_id: str) -> dict:
        """查询训练任务状态"""
        job = self._jobs.get(job_id)
        if not job:
            return {"success": False, "error": "任务不存在"}
        
        return {
            "success": True,
            "job_id": job.job_id,
            "status": job.status,
            "progress": job.progress,
            "voice_id": job.voice_id if job.status == "completed" else None,
            "mode": self._mode,
            "error": job.error,
            "has_audio": bool(job.output_audio_base64),
        }
    
    def get_job_result(self, job_id: str) -> dict:
        """获取训练结果（含生成的音频）"""
        job = self._jobs.get(job_id)
        if not job:
            return {"success": False, "error": "任务不存在"}
        
        if job.status != "completed":
            return {"success": False, "error": f"训练未完成 (状态: {job.status})"}
        
        return {
            "success": True,
            "job_id": job.job_id,
            "voice_id": job.voice_id,
            "audio_base64": job.output_audio_base64,
            "audio_format": job.output_audio_format,
            "mode": self._mode,
        }


# ═══════════════════════════════════════════════════════════
# 全局单例
# ═══════════════════════════════════════════════════════════

_trainer: Optional[VoiceTrainer] = None

def get_trainer() -> VoiceTrainer:
    global _trainer
    if _trainer is None:
        _trainer = VoiceTrainer()
    return _trainer
