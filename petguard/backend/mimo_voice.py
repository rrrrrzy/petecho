"""
Xiaomi MiMo 语音合成集成 — Voice Clone + TTS v2.5

实测可用 API：
  Base URL: https://token-plan-cn.xiaomimimo.com/v1
  Endpoint: /chat/completions
  Model: mimo-v2-tts
  调用方式: Chat API + assistant role → 返回 base64 WAV 音频

工作流程:
  1. 安抚触发 → 构造 assistant 消息（要说的文本）
  2. 调用 /chat/completions → 获取 choices[0].message.audio.data
  3. 解码 base64 → WAV 音频 → 播放

注意：当前 Token Plan 版本不支持音色克隆（voice clone），
      只能使用默认音色。音色克隆需要正式商用 API Key。
"""

import os
import json
import time
import base64
from typing import Optional, Dict
from dataclasses import dataclass, field
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError


# ═══════════════════════════════════════════════════════════
# 配置
# ═══════════════════════════════════════════════════════════

MIMO_API_KEY = os.environ.get("MIMO_API_KEY", "")
MIMO_BASE_URL = os.environ.get("MIMO_BASE_URL", "https://token-plan-cn.xiaomimimo.com/v1")
MIMO_TTS_MODEL = "mimo-v2-tts"                       # 普通 TTS
MIMO_VOICECLONE_MODEL = "mimo-v2.5-tts-voiceclone"   # 🔥 音色克隆（必须传 audio 参数）

# MiMo 支持的音频格式
SUPPORTED_FORMATS = {"mp3", "flac", "m4a", "wav", "ogg"}


def convert_audio_to_wav(audio_base64: str) -> tuple:
    """
    将任意音频转为 MiMo 兼容的 WAV 格式
    
    浏览器 MediaRecorder 录的是 WebM/Opus，
    MiMo 只支持 mp3/flac/m4a/wav/ogg，所以需要转码。
    
    返回: (base64_wav, mime_type) 或 (原始, 原始mime) 如果无需转换
    """
    import subprocess
    import tempfile
    
    # 检测是否已是有效 WAV
    try:
        raw = base64.b64decode(audio_base64)
        if raw[:4] == b'RIFF' and raw[8:12] == b'WAVE':
            return audio_base64, "audio/wav"  # 已是 WAV，无需转换
    except:
        pass
    
    # 需要转码 → 写临时文件 → ffmpeg 转 WAV
    try:
        with tempfile.NamedTemporaryFile(suffix='.input', delete=False) as tmp_in:
            tmp_in.write(base64.b64decode(audio_base64))
            tmp_in_path = tmp_in.name
        
        tmp_out_path = tmp_in_path + '.wav'
        
        result = subprocess.run(
            ['ffmpeg', '-y', '-i', tmp_in_path, '-acodec', 'pcm_s16le', 
             '-ar', '16000', '-ac', '1', tmp_out_path],
            capture_output=True, text=True, timeout=30
        )
        
        if result.returncode == 0:
            with open(tmp_out_path, 'rb') as f:
                wav_b64 = base64.b64encode(f.read()).decode('utf-8')
            os.unlink(tmp_in_path)
            os.unlink(tmp_out_path)
            return wav_b64, "audio/wav"
        else:
            # ffmpeg 失败，保留原始
            os.unlink(tmp_in_path)
            return audio_base64, "audio/webm"
    except FileNotFoundError:
        # ffmpeg 未安装，保留原始
        pass
    except Exception:
        pass
    
    return audio_base64, "audio/webm"

# 可用音色（已验证 13 种全部可用）
AVAILABLE_VOICES = [
    "default",      # 默认
    "male",         # 通用男声
    "female",       # 通用女声
    "zh-male",      # 中文男声
    "zh-female",    # 中文女声
    "alloy",        # OpenAI 兼容
    "echo",
    "fable",
    "onyx",
    "nova",
    "shimmer",
    "coral",
    "sage",
]

# 默认安抚音色: 中文女声（温柔亲切）
DEFAULT_COMFORT_VOICE = "zh-female"

# 安抚预设文本
COMFORT_PHRASES = {
    "mild": [
        "乖，好好休息哦~",
        "没事的，安静下来吧",
        "乖乖的，爸爸很快就回来",
    ],
    "moderate": [
        "别怕别怕，爸爸在呢，安静下来吧",
        "乖，听话，爸爸马上就到家了",
        "好了好了，安静下来，爸爸很快就回来啦",
    ],
    "stress": [
        "乖！别怕！爸爸在！安静下来！",
        "没事的没事的，爸爸在这里，乖！",
        "停下来，安静，爸爸马上到！",
    ],
}

# 默认安抚文本
DEFAULT_COMFORT_TEXT = {
    "mild": "乖，好好休息哦~",
    "moderate": "乖，安静下来，爸爸很快就回来啦",
    "stress": "乖！别怕！爸爸在！安静下来！",
}


class MiMoVoiceClient:
    """
    Xiaomi MiMo TTS v2.5 客户端
    
    通过 Chat Completions API 调用 mimo-v2-tts 模型生成语音。
    音频格式: WAV (base64 编码)
    """
    
    def __init__(self, api_key: str = None, base_url: str = None):
        self.api_key = api_key or MIMO_API_KEY
        self.base_url = (base_url or MIMO_BASE_URL).rstrip("/")
        
    @property
    def is_configured(self) -> bool:
        return bool(self.api_key and self.api_key != "your-api-key-here")
    
    # ═══════════════════════════════════════════════════════
    # 核心: TTS 语音合成
    # ═══════════════════════════════════════════════════════
    
    def synthesize(
        self,
        text: str,
        voice: str = None,
        speed: float = 0.9,
        emotion: str = "gentle",
        response_format: str = "wav",
        reference_audio: str = None,      # base64 音频 → 音色克隆！
        reference_text: str = None,        # 参考音频中说的话
    ) -> dict:
        """
        文本转语音（支持音色克隆）
        
        参数:
        - text: 要合成的话
        - voice: 音色预设 (default/male/female/zh-male/...)
        - speed: 语速 0.5-1.5
        - emotion: 语气 gentle/warm/reassuring
        - response_format: wav/mp3
        - reference_audio: 🔥 参考音频 base64 → 启用音色克隆
        - reference_text: 参考音频中说的话
        
        两种模式:
        1. 普通 TTS: 指定 voice 预设
        2. 音色克隆: 传入 reference_audio → 用参考音频的音色朗读 text
        
        返回:
        {
            "success": True,
            "audio_base64": "UklGRiQ6Ag...",
            "audio_format": "wav",
            "text": "豆包乖...",
            "cloned": True/False,
        }
        """
        if not self.is_configured:
            return {
                "success": False,
                "error": "请先配置 MIMO_API_KEY 环境变量",
            }
        
        # 在文本中附加语气提示
        styled_text = text
        if emotion == "warm":
            styled_text = f"用温暖亲切的语气说：{text}"
        elif emotion == "reassuring":
            styled_text = f"用坚定安抚的语气说：{text}"
        
        # 构建请求体
        model = MIMO_VOICECLONE_MODEL if reference_audio else MIMO_TTS_MODEL
        
        if reference_audio:
            # 🔥 克隆模式: user 为空，assistant 是要合成的话
            messages = [
                {"role": "user", "content": ""},
                {"role": "assistant", "content": styled_text},
            ]
        else:
            # 普通 TTS 模式
            messages = [
                {"role": "assistant", "content": styled_text},
            ]
        
        payload_dict = {
            "model": model,
            "messages": messages,
            "max_tokens": 500,
        }
        
        # 🔥 音色克隆：audio.voice = data URI
        if reference_audio:
            # 自动转码：浏览器 WebM → MiMo 兼容的 WAV
            converted_audio, mime_type = convert_audio_to_wav(reference_audio)
            payload_dict["audio"] = {
                "format": response_format,
                "voice": f"data:{mime_type};base64,{converted_audio}"
            }
            # 普通 TTS 参数不适用于克隆模式
        else:
            # 普通 TTS 参数
            if voice:
                payload_dict["voice"] = voice
            if speed != 0.9:
                payload_dict["speed"] = speed
            if emotion != "gentle":
                payload_dict["emotion"] = emotion
            if response_format != "wav":
                payload_dict["response_format"] = response_format
        
        payload = json.dumps(payload_dict).encode("utf-8")
        
        try:
            req = Request(
                f"{self.base_url}/chat/completions",
                data=payload,
                headers={
                    "Authorization": f"Bearer {self.api_key}",
                    "Content-Type": "application/json",
                },
                method="POST",
            )
            with urlopen(req, timeout=30) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                
                # 检查错误
                if "error" in data:
                    return {
                        "success": False,
                        "error": data["error"].get("message", str(data["error"])),
                    }
                
                # 提取音频数据
                choices = data.get("choices", [])
                if not choices:
                    return {"success": False, "error": "TTS 返回为空"}
                
                audio_info = choices[0].get("message", {}).get("audio", {})
                audio_base64 = audio_info.get("data", "")
                audio_id = audio_info.get("id", "")
                
                if not audio_base64:
                    return {"success": False, "error": "未获取到音频数据"}
                
                # 估算时长（WAV: 采样率约 24000 Hz, 16-bit mono → 48000 bytes/sec）
                try:
                    audio_bytes = base64.b64decode(audio_base64)
                    # WAV header 44 bytes, data at offset 40-44 is data size
                    data_size = len(audio_bytes) - 44
                    duration_sec = round(data_size / 48000, 1) if data_size > 0 else 0
                except:
                    duration_sec = 0
                
                return {
                    "success": True,
                    "audio_base64": audio_base64,
                    "audio_format": response_format,
                    "audio_id": audio_id,
                    "text": text,
                    "duration_sec": duration_sec,
                    "cloned": bool(reference_audio),
                }
                
        except HTTPError as e:
            error_body = e.read().decode("utf-8", errors="ignore")
            return {"success": False, "error": f"HTTP {e.code}: {error_body[:200]}"}
        except URLError as e:
            return {"success": False, "error": f"网络错误: {str(e.reason)}"}
        except Exception as e:
            return {"success": False, "error": str(e)}
    
    # ═══════════════════════════════════════════════════════
    # 安抚语音 — 高级封装
    # ═══════════════════════════════════════════════════════
    
    def comfort_speech(
        self,
        pet_name: str = "豆包",
        anxiety_level: str = "moderate",
        custom_text: str = None,
        reference_audio: str = None,
        reference_text: str = None,
    ) -> dict:
        """
        根据焦虑等级生成安抚语音（支持音色克隆）
        
        参数:
        - pet_name: 宠物名
        - anxiety_level: mild / moderate / stress
        - custom_text: 自定义安抚文本
        - reference_audio: 🔥 主人声纹 base64 → 克隆音色
        - reference_text: 参考音频中说的话
        """
        if not self.is_configured:
            return {"success": False, "error": "请先配置 MIMO_API_KEY"}
        
        if custom_text:
            text = custom_text
            emotion = "gentle"
        else:
            text = DEFAULT_COMFORT_TEXT.get(anxiety_level, DEFAULT_COMFORT_TEXT["moderate"])
            emotion = {
                "mild": "gentle",
                "moderate": "warm",
                "stress": "reassuring",
            }.get(anxiety_level, "warm")
        
        voice = None if reference_audio else DEFAULT_COMFORT_VOICE
        
        return self.synthesize(
            text=text,
            voice=voice,
            emotion=emotion,
            reference_audio=reference_audio,
            reference_text=reference_text,
        )
    
    # ═══════════════════════════════════════════════════════
    # 获取预设安抚短语列表
    # ═══════════════════════════════════════════════════════
    
    def get_phrases(self, anxiety_level: str = "moderate") -> list:
        """获取指定焦虑等级的安抚短语列表"""
        return COMFORT_PHRASES.get(anxiety_level, COMFORT_PHRASES["moderate"])


# ═══════════════════════════════════════════════════════════
# 全局单例
# ═══════════════════════════════════════════════════════════

_voice_client: Optional[MiMoVoiceClient] = None


def get_voice_client() -> MiMoVoiceClient:
    global _voice_client
    if _voice_client is None:
        _voice_client = MiMoVoiceClient()
    return _voice_client
