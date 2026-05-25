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
frames = []
for i in range(16000):
    val = int(8000 * math.sin(2*math.pi*440*i/16000))
    frames.append(struct.pack('<h', max(-32768, min(32767, val))))
buf = io.BytesIO()
with wave.open(buf, 'w') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000)
    w.writeframes(b''.join(frames))
b64 = base64.b64encode(buf.getvalue()).decode()
print(b64)
" 2>&1`);
  const audioB64 = (gen.stdout || '').trim();
  console.log(`WAV: ${audioB64.length} 字符, RIFF: ${audioB64.slice(0,4) === 'UklG' ? 'YES' : 'NO'}`);
  
  // 🔥 Test through our backend
  console.log('🔥 通过 PetGuard API 测试音色克隆...\n');
  const r = await runCommand(conn, `curl -s --max-time 25 -X POST http://localhost:8765/api/voice/comfort \
    -H "Content-Type: application/json" \
    -d '{"pet_name":"豆包","anxiety_level":"moderate","reference_audio":"${audioB64}","reference_text":"你好测试"}' 2>&1`);
  const resp = (r.stdout || r.stderr || '').trim();
  
  if (resp.includes('"cloned":true')) {
    console.log('🎉🎉🎉 音色克隆端到端成功！');
    const text = (resp.match(/"text":"([^"]+)"/)||['',''])[1];
    const dur = (resp.match(/"duration_sec":([\d.]+)/)||['',''])[1];
    const cloned = resp.includes('"cloned":true');
    console.log(`   文本: "${text}"`);
    console.log(`   时长: ${dur}秒`);
    console.log(`   克隆: ${cloned}`);
  } else if (resp.includes('"success":true')) {
    console.log('✅ TTS成功但非克隆:', resp.slice(0, 200));
  } else {
    console.log('❌:', resp.slice(0, 300));
  }
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
