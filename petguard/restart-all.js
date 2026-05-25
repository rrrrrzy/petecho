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
  
  // Upload fixed mimo_voice.py
  console.log('📤 上传修复...');
  await new Promise((r, rej) => sftp.fastPut('petguard/backend/mimo_voice.py', '/root/petguard/backend/mimo_voice.py', e => e ? rej(e) : r()));
  await new Promise((r, rej) => sftp.fastPut('petguard/backend/voice_trainer.py', '/root/petguard/backend/voice_trainer.py', e => e ? rej(e) : r()));
  console.log(' ✅');
  
  // Clean + restart everything
  console.log('🧹 清理 + 重启...');
  await runCommand(conn, 'cd /root/petguard/backend && find . -name "*.pyc" -delete && find . -name "__pycache__" -type d -exec rm -rf {} + 2>/dev/null; pkill -f "python3" 2>/dev/null; pkill -f "next dev" 2>/dev/null; sleep 2; echo done');
  
  // Restart backend
  console.log('🚀 后端...');
  await runCommand(conn, `cd /root/petguard/backend && MIMO_API_KEY="${KEY}" nohup python3 main.py > /tmp/petguard-backend.log 2>&1 &`);
  
  // Restart frontend
  console.log('🌐 前端...');
  await runCommand(conn, 'cd /root/petguard/frontend && nohup npm run dev > /tmp/petguard-frontend.log 2>&1 &');
  
  // Restart socat
  console.log('🔌 socat...');
  await runCommand(conn, 'pkill socat 2>/dev/null; sleep 1; nohup socat TCP-LISTEN:6006,fork,reuseaddr TCP:localhost:3000 > /dev/null 2>&1 &; nohup socat TCP-LISTEN:6008,fork,reuseaddr TCP:localhost:8765 > /dev/null 2>&1 &; echo done');
  
  await new Promise(r => setTimeout(r, 6000));
  
  // Test
  console.log('\n🧪 测试克隆...');
  const gen = await runCommand(conn, `python3 -c "
import struct, base64, wave, io, math
buf = io.BytesIO()
with wave.open(buf, 'w') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000)
    for i in range(16000):
        val = int(8000 * math.sin(2*math.pi*440*i/16000))
        buf.write(struct.pack('<h', max(-32768, min(32767, val))))
print(base64.b64encode(buf.getvalue()).decode())
" 2>&1`);
  const audioB64 = (gen.stdout || '').trim();
  
  const r = await runCommand(conn, `curl -s --max-time 20 -X POST http://localhost:8765/api/voice/comfort -H "Content-Type: application/json" -d '{"reference_audio":"${audioB64}","reference_text":"test"}' 2>&1 | head -c 300`);
  const resp = (r.stdout || r.stderr || '').trim();
  if (resp.includes('"cloned":true')) {
    console.log('🎉 音色克隆成功！');
  } else if (resp.includes('"success":true')) {
    console.log('✅ TTS 成功（非克隆）:', resp.slice(0,150));
  } else {
    console.log('❌:', resp.slice(0,200));
  }
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
