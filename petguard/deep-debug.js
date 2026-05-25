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
  
  // Dump the EXACT payload being sent
  const dump = await runCommand(conn, `cd /root/petguard/backend && python3 -c "
import json, struct, base64, wave, io, math

# Generate reference audio
buf = io.BytesIO()
with wave.open(buf, 'w') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000)
    for i in range(16000):
        val = int(8000 * math.sin(2*math.pi*440*i/16000))
        buf.write(struct.pack('<h', max(-32768, min(32767, val))))
ref_audio = base64.b64encode(buf.getvalue()).decode()

# Construct payload EXACTLY like mimo_voice.py does
styled_text = '你好测试'
mime_type = 'audio/wav'
response_format = 'wav'

payload = {
    'model': 'mimo-v2.5-tts-voiceclone',
    'messages': [
        {'role': 'user', 'content': ''},
        {'role': 'assistant', 'content': styled_text}
    ],
    'max_tokens': 500,
    'audio': {
        'format': response_format,
        'voice': f'data:{mime_type};base64,{ref_audio}'
    }
}

json_str = json.dumps(payload)
# Print key parts for comparison
print('VOICE_PREFIX:', payload['audio']['voice'][:60])
print('VOICE_LEN:', len(payload['audio']['voice']))
print('REF_AUDIO_LEN:', len(ref_audio))
print('JSON_LEN:', len(json_str))

# Now test sending this EXACT payload via urllib (like our code does)
from urllib.request import Request, urlopen
req = Request(
    'https://token-plan-cn.xiaomimimo.com/v1/chat/completions',
    data=json_str.encode('utf-8'),
    headers={
        'Authorization': 'Bearer tp-c7cl4u66b3henw8q25apkcg1a9kvcyv0zmg4zrd74dinntsf',
        'Content-Type': 'application/json',
    },
    method='POST',
)
try:
    with urlopen(req, timeout=15) as resp:
        data = json.loads(resp.read().decode('utf-8'))
        if 'error' in data:
            print('API_ERROR:', data['error'].get('message','')[:200])
        else:
            audio = data.get('choices',[{}])[0].get('message',{}).get('audio',{})
            print('SUCCESS:', bool(audio.get('data')))
            print('AUDIO_LEN:', len(audio.get('data','')))
except Exception as e:
    print('EXCEPTION:', str(e)[:200])
" 2>&1`);
  console.log((dump.stdout || dump.stderr));
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
