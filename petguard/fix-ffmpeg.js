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
  
  const sftp = await new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => err ? reject(err) : resolve(sftp));
  });
  
  // Upload
  await new Promise((r, rej) => sftp.fastPut('petguard/backend/mimo_voice.py', '/root/petguard/backend/mimo_voice.py', e => e ? rej(e) : r()));
  console.log('📤 mimo_voice.py ✅');
  
  // Install ffmpeg
  console.log('📦 安装 ffmpeg...');
  const ffmpeg = await runCommand(conn, 'which ffmpeg 2>/dev/null && echo "already installed" || (apt-get update -qq && apt-get install -y -qq ffmpeg 2>&1 | tail -3)');
  console.log((ffmpeg.stdout||ffmpeg.stderr||'').slice(0, 200));
  
  // Restart backend
  console.log('🔄 重启后端...');
  await runCommand(conn, 'cd /root/petguard/backend && find . -name "*.pyc" -delete 2>/dev/null; pkill -f "python3 main.py" 2>/dev/null; sleep 2');
  await runCommand(conn, `cd /root/petguard/backend && MIMO_API_KEY="${KEY}" nohup python3 main.py > /tmp/petguard-backend.log 2>&1 &`);
  await new Promise(r => setTimeout(r, 4000));
  
  // Test basic TTS
  const tts = await runCommand(conn, 'curl -s --max-time 15 -X POST http://localhost:8765/api/voice/comfort -H "Content-Type: application/json" -d \'{"pet_name":"test","anxiety_level":"mild"}\' 2>&1 | head -c 150');
  console.log('\n普通 TTS:', ((tts.stdout||tts.stderr||'').includes('success') ? '✅' : '❌'));
  
  // Generate WAV and test clone
  const gen = await runCommand(conn, `python3 -c "
import struct, base64, wave, io, math
frames = []
for i in range(16000):
    val = int(8000 * math.sin(2*math.pi*440*i/16000))
    frames.append(struct.pack('<h', max(-32768, min(32767, val))))
buf = io.BytesIO()
with wave.open(buf, 'w') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000)
    w.writeframes(b''.join(frames))
print(base64.b64encode(buf.getvalue()).decode())
" 2>&1`);
  const audioB64 = (gen.stdout || '').trim();
  
  if (audioB64) {
    const clone = await runCommand(conn, `curl -s --max-time 25 -X POST http://localhost:8765/api/voice/comfort \
      -H "Content-Type: application/json" \
      -d '{"reference_audio":"${audioB64}","reference_text":"test","custom_text":"你好克隆"}' 2>&1 | head -c 200`);
    const resp = (clone.stdout||clone.stderr||'').trim();
    if (resp.includes('"cloned":true')) {
      console.log('🎉 音色克隆: ✅ 成功！');
    } else {
      console.log('克隆:', (resp.match(/"message":"([^"]+)"/)||['',resp.slice(0,100)])[1]);
    }
  }
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
