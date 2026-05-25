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
  
  // Dump what our backend actually sends
  const dump = await runCommand(conn, `cd /root/petguard/backend && python3 -c "
import json
from mimo_voice import MiMoVoiceClient

# Generate test audio
import struct, base64, wave, io, math
buf = io.BytesIO()
with wave.open(buf, 'w') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000)
    for i in range(16000):
        val = int(8000 * math.sin(2*math.pi*440*i/16000))
        buf.write(struct.pack('<h', max(-32768, min(32767, val))))
ref_audio = base64.b64encode(buf.getvalue()).decode()

c = MiMoVoiceClient()
c.api_key = 'tp-c7cl4u66b3henw8q25apkcg1a9kvcyv0zmg4zrd74dinntsf'
c.base_url = 'https://token-plan-cn.xiaomimimo.com/v1'

# Call synthesize with reference_audio
result = c.synthesize(
    text='你好测试克隆',
    reference_audio=ref_audio,
    reference_text='你好这是参考',
    emotion='gentle'
)

print('SUCCESS:', result.get('success'))
print('CLONED:', result.get('cloned'))
print('ERROR:', result.get('error', '')[:200])
" 2>&1`);
  console.log((dump.stdout || dump.stderr));
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
