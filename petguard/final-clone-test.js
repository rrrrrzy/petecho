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
  
  // Generate real audio
  const gen = await runCommand(conn, `python3 -c "
import struct, base64, wave, io, math
buf = io.BytesIO()
with wave.open(buf, 'w') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000)
    for i in range(8000):
        val = int(8000 * math.sin(2*math.pi*440*i/16000))
        buf.write(struct.pack('<h', max(-32768, min(32767, val))))
print(base64.b64encode(buf.getvalue()).decode())
" 2>&1`);
  const audioB64 = (gen.stdout || '').trim();
  console.log(`参考音频: ${audioB64.length} 字符 (0.5秒)\n`);
  
  // 🔥 Test voice clone
  console.log('🔥 测试音色克隆...');
  const r = await runCommand(conn, `curl -s --max-time 30 -X POST http://localhost:8765/api/voice/comfort \
    -H "Content-Type: application/json" \
    -d '{"pet_name":"豆包","anxiety_level":"moderate","reference_audio":"${audioB64}","reference_text":"你好这是测试音频"}' 2>&1`);
  const resp = (r.stdout || r.stderr || '');
  
  if (resp.includes('"cloned":true')) {
    console.log('🎉 音色克隆成功！');
    const text = (resp.match(/"text":"([^"]+)"/)||['',''])[1];
    const dur = (resp.match(/"duration_sec":([\d.]+)/)||['',''])[1];
    console.log(`   文本: "${text}"`);
    console.log(`   时长: ${dur}秒`);
  } else if (resp.includes('"success":true')) {
    console.log('✅ 成功但非克隆模式');
    console.log('  ', resp.slice(0, 200));
  } else {
    console.log('❌ 失败:', resp.slice(0, 400));
  }
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
