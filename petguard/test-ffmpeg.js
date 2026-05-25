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
  
  console.log('🧪 测试 ffmpeg WebM→WAV 转码...\n');
  
  // Generate a fake WebM-like file (just to test ffmpeg pipeline)
  // Actually, let's test the convert_audio_to_wav function with a known RIFF WAV (should pass through)
  const test = await runCommand(conn, `cd /root/petguard/backend && python3 -c "
from mimo_voice import convert_audio_to_wav
import struct, base64, wave, io, math

# Test 1: Proper WAV → should pass through unchanged
frames = []
for i in range(16000):
    val = int(8000 * math.sin(2*math.pi*440*i/16000))
    frames.append(struct.pack('<h', max(-32768, min(32767, val))))
buf = io.BytesIO()
with wave.open(buf, 'w') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000)
    w.writeframes(b''.join(frames))
wav_b64 = base64.b64encode(buf.getvalue()).decode()

converted, mime = convert_audio_to_wav(wav_b64)
print(f'Test 1 (WAV): mime={mime}, same={converted == wav_b64}, len={len(converted)}')

# Test 2: Raw bytes (no header) → ffmpeg should try to convert
raw_b64 = base64.b64encode(b''.join(frames)).decode()
converted2, mime2 = convert_audio_to_wav(raw_b64)
print(f'Test 2 (raw): mime={mime2}, len={len(converted2)}')
" 2>&1`);
  console.log((test.stdout || test.stderr));
  
  // Also verify ffmpeg is installed
  const ffmpeg = await runCommand(conn, 'ffmpeg -version 2>&1 | head -2');
  console.log('\nffmpeg:', (ffmpeg.stdout||ffmpeg.stderr||'').slice(0, 100));
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
