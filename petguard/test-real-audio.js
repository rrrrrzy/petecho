const { Client } = require('ssh2');
const HOST = 'connect.westb.seetacloud.com';
const PORT = 46029;
const USER = 'root';
const PASS = 'ucsTRZxlW+84';
const KEY = 'tp-c7cl4u66b3henw8q25apkcg1a9kvcyv0zmg4zrd74dinntsf';
const BASE = 'https://token-plan-cn.xiaomimimo.com/v1';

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
  
  // Generate a real minimal WAV file and base64 encode it
  console.log('🎵 生成真实 WAV 音频...');
  const genAudio = await runCommand(conn, `python3 -c "
import struct, base64, wave, io

# Generate 1 second of 16kHz 16-bit mono sine wave
buf = io.BytesIO()
with wave.open(buf, 'w') as w:
    w.setnchannels(1)
    w.setsampwidth(2)
    w.setframerate(16000)
    # 440Hz sine, 1 second
    import math
    frames = []
    for i in range(16000):
        val = int(16000 * math.sin(2 * math.pi * 440 * i / 16000))
        frames.append(struct.pack('<h', max(-32768, min(32767, val))))
    w.writeframes(b''.join(frames))

audio_b64 = base64.b64encode(buf.getvalue()).decode()
print(f'AUDIO_B64_START{{audio_b64[:50]}}...AUDIO_B64_END')
print(f'LENGTH:{len(audio_b64)}')
" 2>&1`);
  const genOut = genAudio.stdout || genAudio.stderr || '';
  const audioMatch = genOut.match(/AUDIO_B64_START(.+?)\.\.\.AUDIO_B64_END/);
  const lenMatch = genOut.match(/LENGTH:(\d+)/);
  
  if (!audioMatch) {
    console.log('❌ 音频生成失败:', genOut.slice(0, 200));
    conn.end();
    return;
  }
  
  const audioB64 = audioMatch[1];
  console.log(`✅ 生成 WAV: ${lenMatch?.[1] || '?'} 字符 base64\n`);
  
  // NOW test with REAL audio
  const MODEL = 'mimo-v2.5-tts-voiceclone';
  
  async function test(label, body) {
    const payload = JSON.stringify(body).replace(/'/g, "'\\''");
    const r = await runCommand(conn, `curl -s --max-time 20 "${BASE}/chat/completions" -H "Authorization: Bearer ${KEY}" -H "Content-Type: application/json" -d '${payload}' 2>&1 | head -c 600`);
    const resp = (r.stdout || r.stderr || '').trim();
    const hasAudio = resp.includes('"audio"') && resp.includes('"data"');
    const err = resp.match(/"message":"([^"]+)"/);
    const code = resp.match(/"code":"([^"]+)"/);
    console.log(`${hasAudio ? '✅' : err ? '❌' : '⬜'} ${label}`);
    if (err) console.log(`   ${err[1].slice(0, 150)}`);
    if (code) console.log(`   code: ${code[1]}`);
    if (!hasAudio && !err) console.log(`   ${resp.slice(0, 200)}`);
    return resp;
  }
  
  console.log('── 用真实音频测试 voiceclone ──\n');
  
  // Test 1: reference_audio
  await test('reference_audio', {
    model: MODEL,
    messages: [{ role: 'assistant', content: '你好，克隆音色测试' }],
    reference_audio: audioB64,
    max_tokens: 500,
  });
  
  // Test 2: prompt_wav
  await test('prompt_wav + prompt_text', {
    model: MODEL,
    messages: [{ role: 'assistant', content: '用我的声音说：你好世界' }],
    prompt_wav: audioB64,
    prompt_text: '这是参考音频的内容',
    max_tokens: 500,
  });
  
  // Test 3: audio in content array
  await test('content array with audio', {
    model: MODEL,
    messages: [{
      role: 'user',
      content: [
        { type: 'text', text: '用下面的声音朗读' },
        { type: 'input_audio', input_audio: audioB64 },
      ]
    }, {
      role: 'assistant',
      content: '你好，这是克隆后的语音',
    }],
    max_tokens: 500,
  });
  
  // Test 4: Try commercial endpoint
  console.log('\n── 测试商用端点 (api.xiaomimimo.com) ──');
  const commTest1 = await runCommand(conn, `curl -s --max-time 10 "https://api.xiaomimimo.com/v1/models" -H "Authorization: Bearer ${KEY}" 2>&1 | head -c 300`);
  console.log('商用 /v1/models:', (commTest1.stdout || commTest1.stderr || '').slice(0, 150));
  
  const commTest2 = await runCommand(conn, `curl -s --max-time 15 "https://api.xiaomimimo.com/v1/chat/completions" -H "Authorization: Bearer ${KEY}" -H "Content-Type: application/json" -d '{"model":"mimo-v2.5-tts-voiceclone","messages":[{"role":"assistant","content":"商用端点测试"}],"max_tokens":200}' 2>&1 | head -c 300`);
  console.log('商用 TTS:', (commTest2.stdout || commTest2.stderr || '').slice(0, 150));
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
