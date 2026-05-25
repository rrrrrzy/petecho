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
  
  // Generate a tiny real MP3-like audio (or use WAV), base64 it
  console.log('🎵 生成测试音频...');
  const gen = await runCommand(conn, `python3 -c "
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
  const audioB64 = (gen.stdout || '').trim();
  if (!audioB64) { console.log('生成失败'); conn.end(); return; }
  console.log(`✅ ${audioB64.length} 字符\n`);
  
  // Test the EXACT format from the user's code
  console.log('🔬 测试 audio.voice data URI 格式...\n');
  
  const tests = [
    {
      label: 'api.xiaomimimo.com + data URI',
      base: 'https://api.xiaomimimo.com/v1',
      body: {
        model: 'mimo-v2.5-tts-voiceclone',
        messages: [
          { role: 'user', content: '' },
          { role: 'assistant', content: 'Yes, I had a sandwich.' }
        ],
        audio: {
          format: 'wav',
          voice: `data:audio/wav;base64,${audioB64}`
        }
      }
    },
    {
      label: 'token-plan + data URI',
      base: 'https://token-plan-cn.xiaomimimo.com/v1',
      body: {
        model: 'mimo-v2.5-tts-voiceclone',
        messages: [
          { role: 'user', content: '' },
          { role: 'assistant', content: '你好，这是克隆测试' }
        ],
        audio: {
          format: 'wav',
          voice: `data:audio/wav;base64,${audioB64}`
        }
      }
    },
  ];
  
  for (const t of tests) {
    const payload = JSON.stringify(t.body).replace(/'/g, "'\\''");
    const r = await runCommand(conn, `curl -s --max-time 20 "${t.base}/chat/completions" -H "Authorization: Bearer ${KEY}" -H "Content-Type: application/json" -d '${payload}' 2>&1 | head -c 600`);
    const resp = (r.stdout || r.stderr || '').trim();
    const hasAudio = resp.includes('"audio"') && resp.includes('"data"');
    const err = resp.match(/"message":"([^"]+)"/);
    
    if (hasAudio) {
      console.log(`✅ ${t.label}`);
      console.log('   🎉 音色克隆成功！');
      // Check if audio data is different from reference (indicates cloning worked)
      const audioData = (resp.match(/"data":"([^"]{0,50})/)||['',''])[1];
      console.log(`   音频前缀: ${audioData.slice(0,30)}...`);
    } else if (err) {
      console.log(`❌ ${t.label}: ${err[1].slice(0, 120)}`);
    } else {
      console.log(`⬜ ${t.label}: ${resp.slice(0, 150)}`);
    }
  }
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
