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
  
  // Generate WAV, save JSON, test with curl using file
  const test = await runCommand(conn, `cd /tmp && python3 -c "
import json, struct, base64, wave, io, math

buf = io.BytesIO()
with wave.open(buf, 'w') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000)
    for i in range(16000):
        val = int(8000 * math.sin(2*math.pi*440*i/16000))
        buf.write(struct.pack('<h', max(-32768, min(32767, val))))
ref_audio = base64.b64encode(buf.getvalue()).decode()

payload = {
    'model': 'mimo-v2.5-tts-voiceclone',
    'messages': [
        {'role': 'user', 'content': ''},
        {'role': 'assistant', 'content': '你好测试'}
    ],
    'max_tokens': 500,
    'audio': {
        'format': 'wav',
        'voice': f'data:audio/wav;base64,{ref_audio}'
    }
}

with open('/tmp/test_payload.json', 'w') as f:
    json.dump(payload, f)
print('PAYLOAD_WRITTEN')
" 2>&1`);
  
  // Test 1: curl with file
  const r1 = await runCommand(conn, `curl -s --max-time 15 "https://token-plan-cn.xiaomimimo.com/v1/chat/completions" -H "Authorization: Bearer ${KEY}" -H "Content-Type: application/json" -d @/tmp/test_payload.json 2>&1 | head -c 300`);
  console.log('curl + file:', ((r1.stdout||r1.stderr||'').includes('"audio"') ? '✅' : '❌ ' + (r1.stdout||r1.stderr||'').slice(0,150)));
  
  // Test 2: Python urllib with same file
  const r2 = await runCommand(conn, `python3 -c "
import json
from urllib.request import Request, urlopen

with open('/tmp/test_payload.json') as f:
    payload_str = f.read()

req = Request(
    'https://token-plan-cn.xiaomimimo.com/v1/chat/completions',
    data=payload_str.encode('utf-8'),
    headers={
        'Authorization': 'Bearer ${KEY}',
        'Content-Type': 'application/json',
    },
    method='POST',
)
try:
    with urlopen(req, timeout=15) as resp:
        data = json.loads(resp.read().decode('utf-8'))
        if 'error' in data:
            print('urllib ERROR:', data['error'].get('message','')[:200])
        else:
            print('urllib SUCCESS')
except Exception as e:
    print('urllib EXCEPTION:', str(e)[:200])
" 2>&1`);
  console.log((r2.stdout || r2.stderr));
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
