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
  
  // Generate proper WAV and get base64
  const gen = await runCommand(conn, `python3 -c "
import struct, base64, wave, io, math
buf = io.BytesIO()
with wave.open(buf, 'w') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000)
    frames = []
    for i in range(16000):
        val = int(8000 * math.sin(2*math.pi*440*i/16000))
        frames.append(struct.pack('<h', max(-32768, min(32767, val))))
    w.writeframes(b''.join(frames))
print('B64:' + base64.b64encode(buf.getvalue()).decode())
" 2>&1`);
  const audioB64 = (gen.stdout || '').match(/B64:(.+)/)?.[1] || '';
  if (!audioB64) { console.log('生成失败:', gen.stdout?.slice(0,200)); conn.end(); return; }
  console.log(`WAV: ${audioB64.length} 字符\n`);
  
  // Try different mime types
  const mimes = ['audio/wav', 'audio/wave', 'audio/x-wav', 'audio/mpeg'];
  
  for (const mime of mimes) {
    const dataUri = `data:${mime};base64,${audioB64}`;
    const payload = JSON.stringify({
      model: 'mimo-v2.5-tts-voiceclone',
      messages: [
        { role: 'user', content: '' },
        { role: 'assistant', content: '你好测试' }
      ],
      audio: { format: 'wav', voice: dataUri }
    }).replace(/'/g, "'\\''");
    
    const r = await runCommand(conn, `curl -s --max-time 15 "https://token-plan-cn.xiaomimimo.com/v1/chat/completions" -H "Authorization: Bearer tp-c7cl4u66b3henw8q25apkcg1a9kvcyv0zmg4zrd74dinntsf" -H "Content-Type: application/json" -d '${payload}' 2>&1 | head -c 300`);
    const resp = (r.stdout||r.stderr||'').trim();
    const ok = resp.includes('"audio"') && resp.includes('"data"');
    const err = resp.match(/"message":"([^"]+)"/);
    console.log(`${ok ? '✅' : '❌'} ${mime}: ${ok ? '克隆成功!' : (err?.[1] || resp).slice(0, 120)}`);
  }
  
  // Also try with the correct mime but stripped data URI prefix
  console.log('\n── 无 data: 前缀 ──');
  const r2 = await runCommand(conn, `curl -s --max-time 15 "https://token-plan-cn.xiaomimimo.com/v1/chat/completions" \
    -H "Authorization: Bearer tp-c7cl4u66b3henw8q25apkcg1a9kvcyv0zmg4zrd74dinntsf" \
    -H "Content-Type: application/json" \
    -d '{"model":"mimo-v2.5-tts-voiceclone","messages":[{"role":"user","content":""},{"role":"assistant","content":"test"}],"audio":{"format":"wav","voice":"${audioB64}"}}' 2>&1 | head -c 300`);
  console.log((r2.stdout||r2.stderr||'').slice(0, 200));
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
