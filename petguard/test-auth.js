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
  
  // Generate real audio
  const genAudio = await runCommand(conn, `python3 -c "
import struct, base64, wave, io, math
buf = io.BytesIO()
with wave.open(buf, 'w') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000)
    frames = []
    for i in range(16000):
        val = int(16000 * math.sin(2*math.pi*440*i/16000))
        frames.append(struct.pack('<h', max(-32768, min(32767, val))))
    w.writeframes(b''.join(frames))
print(base64.b64encode(buf.getvalue()).decode())
" 2>&1`);
  const audioB64 = (genAudio.stdout || '').trim();
  if (!audioB64) { console.log('音频生成失败'); conn.end(); return; }
  console.log(`✅ 真实 WAV: ${audioB64.length} 字符\n`);
  
  // Try different auth + URL combinations
  console.log('── 端点/鉴权组合测试 ──\n');
  
  const combos = [
    ['token-plan / Bearer', 'https://token-plan-cn.xiaomimimo.com/v1', 'Bearer'],
    ['api / Bearer', 'https://api.xiaomimimo.com/v1', 'Bearer'],
    ['api / ApiKey', 'https://api.xiaomimimo.com/v1', 'ApiKey'],
    ['token-plan / x-api-key', 'https://token-plan-cn.xiaomimimo.com/v1', 'x-api-key'],
  ];
  
  for (const [label, base, authType] of combos) {
    let authHeader;
    if (authType === 'x-api-key') {
      authHeader = `-H "x-api-key: ${KEY}"`;
    } else if (authType === 'ApiKey') {
      authHeader = `-H "Authorization: ApiKey ${KEY}"`;
    } else {
      authHeader = `-H "Authorization: Bearer ${KEY}"`;
    }
    
    const r = await runCommand(conn, `curl -s --max-time 8 "${base}/models" ${authHeader} 2>&1 | head -c 200`);
    const resp = (r.stdout || r.stderr || '').trim();
    const ok = resp.includes('"data"') || resp.includes('"object"');
    console.log(`${ok ? '✅' : '❌'} ${label}: ${resp.slice(0, 120)}`);
  }
  
  // Try the OpenAI-compatible audio/speech endpoint on token-plan with different auth
  console.log('\n── OpenAI Audio 端点测试 ──');
  const audioEndpoints = [
    ['/audio/speech', 'token-plan-cn.xiaomimimo.com'],
    ['/audio/speech', 'api.xiaomimimo.com'],
    ['/v1/audio/speech', 'token-plan-cn.xiaomimimo.com'],
  ];
  for (const [path, host] of audioEndpoints) {
    const r = await runCommand(conn, `curl -s --max-time 8 "https://${host}${path}" -H "Authorization: Bearer ${KEY}" -H "Content-Type: application/json" -d '{"model":"mimo-v2.5-tts-voiceclone","input":"test","voice":"default"}' 2>&1 | head -c 200`);
    const resp = (r.stdout||r.stderr||'').trim();
    console.log(`${host}${path}: ${resp.slice(0, 120)}`);
  }
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
