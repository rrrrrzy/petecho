#!/bin/bash
# PetGuard 音色克隆 — 一键修复 + 测试脚本
# 在远程服务器上执行: bash /root/petguard/fix-clone.sh

set -e
cd /root/petguard

echo "🔧 PetGuard 音色克隆修复"
echo "========================"
echo ""

# 1. 清理缓存
echo "[1/4] 清理 Python 缓存..."
find backend -name "*.pyc" -delete
find backend -name "__pycache__" -type d -exec rm -rf {} + 2>/dev/null
echo "  ✅ 完成"

# 2. 验证关键代码
echo ""
echo "[2/4] 检查 mimo_voice.py..."
python3 -c "
from mimo_voice import MiMoVoiceClient, MIMO_VOICECLONE_MODEL
c = MiMoVoiceClient()
c.api_key = 'tp-c7cl4u66b3henw8q25apkcg1a9kvcyv0zmg4zrd74dinntsf'
c.base_url = 'https://token-plan-cn.xiaomimimo.com/v1'
print(f'  模型: {MIMO_VOICECLONE_MODEL}')
print(f'  配置: OK' if c.is_configured else '  配置: 未配置 API Key!')
" 2>&1

# 3. 生成测试音频 + 测试克隆
echo ""
echo "[3/4] 生成测试 WAV + 测试音色克隆..."
python3 << 'PYEOF'
import struct, base64, wave, io, math, json, sys
sys.path.insert(0, '/root/petguard/backend')

# 生成正确的 WAV
frames = []
for i in range(16000):
    val = int(8000 * math.sin(2*math.pi*440*i/16000))
    frames.append(struct.pack('<h', max(-32768, min(32767, val))))

buf = io.BytesIO()
with wave.open(buf, 'w') as w:
    w.setnchannels(1)
    w.setsampwidth(2)
    w.setframerate(16000)
    w.writeframes(b''.join(frames))

ref_audio = base64.b64encode(buf.getvalue()).decode()
print(f"  参考音频: {len(ref_audio)} 字符, RIFF header: {buf.getvalue()[:4] == b'RIFF'}")

# 构造请求
payload = {
    'model': 'mimo-v2.5-tts-voiceclone',
    'messages': [
        {'role': 'user', 'content': ''},
        {'role': 'assistant', 'content': '你好这是克隆测试'}
    ],
    'max_tokens': 500,
    'audio': {
        'format': 'wav',
        'voice': f'data:audio/wav;base64,{ref_audio}'
    }
}

from urllib.request import Request, urlopen
req = Request(
    'https://token-plan-cn.xiaomimimo.com/v1/chat/completions',
    data=json.dumps(payload).encode('utf-8'),
    headers={
        'Authorization': 'Bearer tp-c7cl4u66b3henw8q25apkcg1a9kvcyv0zmg4zrd74dinntsf',
        'Content-Type': 'application/json',
    },
    method='POST',
)

try:
    with urlopen(req, timeout=20) as resp:
        data = json.loads(resp.read().decode('utf-8'))
        if 'error' in data:
            print(f"  ❌ API 错误: {data['error'].get('message', '')}")
        else:
            audio_info = data['choices'][0]['message'].get('audio', {})
            if audio_info.get('data'):
                print(f"  🎉 音色克隆成功！")
                print(f"  音频长度: {len(audio_info['data'])} 字符")
                # 保存结果
                with open('/tmp/cloned_audio.b64', 'w') as f:
                    f.write(audio_info['data'])
                out_bytes = base64.b64decode(audio_info['data'])
                with open('/tmp/cloned_output.wav', 'wb') as f:
                    f.write(out_bytes)
                print(f"  已保存: /tmp/cloned_output.wav")
            else:
                print(f"  ❌ 未返回音频")
except Exception as e:
    print(f"  ❌ 异常: {str(e)[:200]}")
PYEOF

# 4. 重启后端
echo ""
echo "[4/4] 重启后端服务..."
pkill -f "python3 main.py" 2>/dev/null || true
sleep 2
cd /root/petguard/backend
MIMO_API_KEY="tp-c7cl4u66b3henw8q25apkcg1a9kvcyv0zmg4zrd74dinntsf" nohup python3 main.py > /tmp/petguard-backend.log 2>&1 &
sleep 3

# 验证
curl -s http://localhost:8765/api/voice/status 2>/dev/null && echo "" || echo "后端启动中..."

echo ""
echo "✅ 修复完成"
echo "  测试音频: /tmp/cloned_output.wav"
echo "  后端日志: tail -f /tmp/petguard-backend.log"
