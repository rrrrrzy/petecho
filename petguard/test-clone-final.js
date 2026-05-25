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
  
  // Kill and restart backend fresh
  await runCommand(conn, 'pkill -f "python3 main.py" 2>/dev/null; sleep 2');
  await runCommand(conn, `cd /root/petguard/backend && MIMO_API_KEY="${KEY}" nohup python3 main.py > /tmp/petguard-backend.log 2>&1 &`);
  await new Promise(r => setTimeout(r, 5000));
  
  console.log('🧪 测试音色克隆...\n');
  
  // Generate real audio
  const gen = await runCommand(conn, `python3 -c "
import struct, base64, wave, io, math
buf = io.BytesIO()
with wave.open(buf, 'w') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000)
    for i in range(16000):
        val = int(16000 * math.sin(2*math.pi*440*i/16000))
        buf.write(struct.pack('<h', max(-32768, min(32767, val))))
print(base64.b64encode(buf.getvalue()).decode())
" 2>&1`);
  const audioB64 = (gen.stdout || '').trim();
  console.log(`参考音频: ${audioB64.length} 字符\n`);
  
  // Test 1: Basic comfort (no clone)
  const r1 = await runCommand(conn, `curl -s --max-time 15 -X POST http://localhost:8765/api/voice/comfort -H "Content-Type: application/json" -d '{"pet_name":"豆包","anxiety_level":"mild"}' 2>&1`);
  console.log('普通 TTS:', ((r1.stdout||r1.stderr||'').includes('success')) ? '✅' : '❌');
  
  // Test 2: Voice CLONE comfort
  const r2 = await runCommand(conn, `curl -s --max-time 20 -X POST http://localhost:8765/api/voice/comfort \
    -H "Content-Type: application/json" \
    -d '{"pet_name":"豆包","anxiety_level":"moderate","reference_audio":"${audioB64}","reference_text":"你好这是测试"}' 2>&1`);
  const resp2 = (r2.stdout || r2.stderr || '');
  if (resp2.includes('"cloned":true')) {
    console.log('🔥 音色克隆: ✅ 成功！');
    const text = (resp2.match(/"text":"([^"]+)"/)||['',''])[1];
    console.log(`   文本: "${text}"`);
    console.log(`   克隆: ${resp2.includes('"cloned":true') ? 'YES' : 'NO'}`);
  } else {
    console.log('音色克隆: ❌');
    console.log('   ', resp2.slice(0, 250));
  }
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
