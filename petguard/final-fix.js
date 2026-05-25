const { Client } = require('ssh2');
const HOST = 'connect.westb.seetacloud.com';
const PORT = 46029;
const USER = 'root';
const PASS = 'ucsTRZxlW+84';
const KEY = 'tp-c7cl4u66b3henw8q25apkcg1a9kvcyv0zmg4zrd74dinntsf';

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
  
  // Step 1: Generate proper WAV, base64 it, save to file
  await runCommand(conn, `python3 << 'PYEOF'
import struct, base64, wave, io, math, json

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

b64 = base64.b64encode(buf.getvalue()).decode()
print(f'WAV_OK:{len(b64)}')
with open('/tmp/clone_audio.b64', 'w') as f:
    f.write(b64)
PYEOF`);
  
  // Read the generated base64
  const readB64 = await runCommand(conn, 'cat /tmp/clone_audio.b64');
  const audioB64 = (readB64.stdout || '').trim();
  console.log(`WAV base64: ${audioB64.length} 字符\n`);
  
  if (!audioB64) { console.log('FAIL: no audio generated'); conn.end(); return; }
  
  // Step 2: Test through our backend API
  console.log('🔥 通过后端 API 测试克隆...');
  const r = await runCommand(conn, `curl -s --max-time 25 -X POST http://localhost:8765/api/voice/comfort \
    -H "Content-Type: application/json" \
    -d '{"reference_audio":"${audioB64}","reference_text":"你好测试","custom_text":"豆包乖爸爸回来了"}' 2>&1`);
  const resp = (r.stdout || r.stderr || '').trim();
  
  if (resp.includes('"cloned":true')) {
    console.log('🎉🎉🎉 端到端音色克隆成功！');
  } else if (resp.includes('"success":true')) {
    console.log('✅ TTS 成功:', resp.slice(0, 150));
  } else {
    const err = (resp.match(/"message":"([^"]+)"/) || [])[1] || resp.slice(0, 200);
    console.log('❌', err);
  }
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
