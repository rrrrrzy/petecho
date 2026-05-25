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
  
  // Generate PROPER WAV using w.writeframes()
  const gen = await runCommand(conn, `python3 -c "
import struct, base64, wave, io, math
buf = io.BytesIO()
frames = []
for i in range(16000):
    val = int(8000 * math.sin(2*math.pi*440*i/16000))
    frames.append(struct.pack('<h', max(-32768, min(32767, val))))
frame_data = b''.join(frames)

with wave.open(buf, 'w') as w:
    w.setnchannels(1)
    w.setsampwidth(2)
    w.setframerate(16000)
    w.writeframes(frame_data)

b64 = base64.b64encode(buf.getvalue()).decode()
# Verify: RIFF header
raw = buf.getvalue()
print(f'OK:{b64[:30]}...|size:{len(b64)}|riff:{raw[:4]==b\"RIFF\"}')
" 2>&1`);
  const genOut = gen.stdout || gen.stderr || '';
  const b64Match = genOut.match(/OK:(.+?)\.\.\.\|/);
  if (!b64Match) { console.log('生成失败:', genOut); conn.end(); return; }
  const audioB64 = genOut.split('|')[0].replace('OK:','');
  console.log(`WAV: ${audioB64.length} 字符, RIFF: ${genOut.includes('riff:True')}\n`);
  
  // Test via curl with file
  const writeFile = await runCommand(conn, `python3 -c "
import json
payload = {
    'model': 'mimo-v2.5-tts-voiceclone',
    'messages': [{'role': 'user', 'content': ''}, {'role': 'assistant', 'content': '你好测试'}],
    'max_tokens': 500,
    'audio': {'format': 'wav', 'voice': 'data:audio/wav;base64,${audioB64}'}
}
with open('/tmp/test2.json', 'w') as f:
    json.dump(payload, f)
print('written')
" 2>&1`);
  
  const r = await runCommand(conn, `curl -s --max-time 15 "https://token-plan-cn.xiaomimimo.com/v1/chat/completions" -H "Authorization: Bearer ${KEY}" -H "Content-Type: application/json" -d @/tmp/test2.json 2>&1 | head -c 300`);
  const resp = (r.stdout||r.stderr||'').trim();
  
  if (resp.includes('"audio"') && resp.includes('"data"')) {
    console.log('🎉 音色克隆成功！(正确 WAV)');
  } else {
    const err = resp.match(/"message":"([^"]+)"/);
    console.log('❌', err?.[1] || resp.slice(0,150));
  }
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
