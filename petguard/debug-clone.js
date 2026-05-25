const { Client } = require('ssh2');
const HOST = 'connect.westb.seetacloud.com';
const PORT = 46029;
const USER = 'root';
const PASS = 'ucsTRZxlW+84';

async function runCommand(conn, cmd) {
  return new Promise((resolve, reject) => {
    conn.exec(cmd, (err, stream) => {
      if (err) return reject(err);
      let out = '', errOut = '';
      stream.on('data', (d) => { out += d.toString(); });
      stream.stderr.on('data', (d) => { errOut += d.toString(); });
      stream.on('close', () => resolve({ stdout: out.trim(), stderr: errOut.trim() }));
    });
  });
}

async function main() {
  const conn = new Client();
  await new Promise((resolve, reject) => {
    conn.on('ready', resolve);
    conn.on('error', reject);
    conn.connect({ host: HOST, port: PORT, username: USER, password: PASS });
  });
  
  // Generate WAV
  const gen = await runCommand(conn, `python3 -c "
import struct, base64, wave, io, math
buf = io.BytesIO()
with wave.open(buf, 'w') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000)
    for i in range(16000):
        val = int(8000 * math.sin(2*math.pi*440*i/16000))
        buf.write(struct.pack('<h', max(-32768, min(32767, val))))
b64 = base64.b64encode(buf.getvalue()).decode()
# Verify it starts with valid WAV header
raw = base64.b64decode(b64)
print(f'OK:{len(b64)}|{raw[:4]}')
" 2>&1`);
  const audioB64 = (gen.stdout || '').match(/OK:(\d+)/)?.[1];
  const audioB64Full = (gen.stdout || '').includes('OK:') ? 
    (gen.stdout || '').split('|')[0].replace('OK:','').split('|')[0] : '';
  
  if (!audioB64) { console.log('gen failed:', gen.stdout); conn.end(); return; }
  
  // Test 1: Direct MiMo (works)
  const directPayload = JSON.stringify({
    model: 'mimo-v2.5-tts-voiceclone',
    messages: [{ role: 'user', content: '' }, { role: 'assistant', content: '你好测试' }],
    audio: { format: 'wav', voice: `data:audio/wav;base64,${audioB64Full}` }
  });
  
  // Test 2: Through our backend (check what it sends)
  // Add debug print to mimo_voice.py temporarily
  const addDebug = await runCommand(conn, `cd /root/petguard/backend && python3 -c "
import json, base64
from mimo_voice import MiMoVoiceClient
c = MiMoVoiceClient()
c.api_key = 'tp-c7cl4u66b3henw8q25apkcg1a9kvcyv0zmg4zrd74dinntsf'
c.base_url = 'https://token-plan-cn.xiaomimimo.com/v1'

# Call synthesize with debug — manually construct what it would send
text = '你好'
reference_audio = '${audioB64Full}'
reference_text = '你好测试'
mime_type = 'audio/wav'

payload = {
    'model': 'mimo-v2.5-tts-voiceclone',
    'messages': [
        {'role': 'user', 'content': ''},
        {'role': 'assistant', 'content': reference_text}
    ],
    'max_tokens': 500,
    'audio': {
        'format': 'wav',
        'voice': f'data:{mime_type};base64,{reference_audio}'
    }
}
print('PAYLOAD_KEYS:', list(payload.keys()))
print('AUDIO:', json.dumps(payload['audio'])[:200])
print('VOICE_PREFIX:', payload['audio']['voice'][:50])
" 2>&1`);
  console.log('后端构造:', (addDebug.stdout||addDebug.stderr));
  
  // Now test both
  console.log('\n── 对比测试 ──');
  
  // Direct
  const r1 = await runCommand(conn, `curl -s --max-time 15 "https://token-plan-cn.xiaomimimo.com/v1/chat/completions" -H "Authorization: Bearer tp-c7cl4u66b3henw8q25apkcg1a9kvcyv0zmg4zrd74dinntsf" -H "Content-Type: application/json" -d '${directPayload.replace(/'/g, "'\\''")}' 2>&1 | head -c 200`);
  console.log('直连MiMo:', ((r1.stdout||r1.stderr||'').includes('"audio"') ? '✅' : '❌ ' + (r1.stdout||r1.stderr||'').slice(0,120)));
  
  // Through backend
  const r2 = await runCommand(conn, `curl -s --max-time 20 -X POST http://localhost:8765/api/voice/comfort -H "Content-Type: application/json" -d '{"pet_name":"test","reference_audio":"${audioB64Full}","reference_text":"你好测试"}' 2>&1 | head -c 300`);
  console.log('后端API:', ((r2.stdout||r2.stderr||'').includes('cloned') ? '✅' : '❌ ' + (r2.stdout||r2.stderr||'').slice(0,150)));
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
