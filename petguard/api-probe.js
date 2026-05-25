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

async function testAPI(conn, label, body) {
  const payload = JSON.stringify(body).replace(/'/g, "'\\''");
  const r = await runCommand(conn, `curl -s --max-time 15 "${BASE}/chat/completions" -H "Authorization: Bearer ${KEY}" -H "Content-Type: application/json" -d '${payload}' 2>&1 | head -c 600`);
  const resp = (r.stdout || r.stderr || '').trim();
  const ok = resp.includes('"audio"') || resp.includes('"tts_speech"');
  const err = resp.includes('"error"') ? (resp.match(/"message":"([^"]+)"/) || ['',''])[1] : '';
  console.log(`${ok ? '✅' : err ? '❌' : '⬜'} ${label}`);
  if (err) console.log(`   Error: ${err}`);
  if (ok) console.log(`   返回音频: ${resp.includes('"audio"') ? '✓' : '✗'}`);
  if (!ok && !err) console.log(`   ${resp.slice(0, 150)}`);
}

async function main() {
  const conn = new Client();
  await new Promise((resolve, reject) => {
    conn.on('ready', resolve);
    conn.on('error', reject);
    conn.connect({ host: HOST, port: PORT, username: USER, password: PASS });
  });
  
  console.log('🔬 Xiaomi MiMo Speech Synthesis v2.5 — 全面 API 探针测试\n');
  console.log(`Base: ${BASE}\n`);
  
  // === 基础 TTS 测试 ===
  console.log('── 1. 基础 TTS ──');
  await testAPI(conn, '默认 TTS', {
    model: 'mimo-v2-tts',
    messages: [{ role: 'assistant', content: '你好，这是测试语音' }],
    max_tokens: 500,
  });
  
  // === 参数测试 ===
  console.log('\n── 2. 参数测试 ──');
  await testAPI(conn, 'speed=0.5 (慢速)', {
    model: 'mimo-v2-tts',
    messages: [{ role: 'assistant', content: '你好，这是慢速测试' }],
    speed: 0.5,
    max_tokens: 500,
  });
  
  await testAPI(conn, 'speed=1.5 (快速)', {
    model: 'mimo-v2-tts',
    messages: [{ role: 'assistant', content: '你好，这是快速测试' }],
    speed: 1.5,
    max_tokens: 500,
  });
  
  await testAPI(conn, 'emotion=gentle', {
    model: 'mimo-v2-tts',
    messages: [{ role: 'assistant', content: '你好，这是温柔语气' }],
    emotion: 'gentle',
    max_tokens: 500,
  });
  
  await testAPI(conn, 'response_format=mp3', {
    model: 'mimo-v2-tts',
    messages: [{ role: 'assistant', content: 'MP3格式测试' }],
    response_format: 'mp3',
    max_tokens: 500,
  });
  
  await testAPI(conn, 'voice=default', {
    model: 'mimo-v2-tts',
    messages: [{ role: 'assistant', content: '指定默认音色' }],
    voice: 'default',
    max_tokens: 500,
  });
  
  await testAPI(conn, 'voice=zh-female-1', {
    model: 'mimo-v2-tts',
    messages: [{ role: 'assistant', content: '中文女声测试' }],
    voice: 'zh-female-1',
    max_tokens: 500,
  });
  
  // === 多模态 / 音色克隆 ===
  console.log('\n── 3. 音色克隆测试 ──');
  
  await testAPI(conn, 'audio input (base64)', {
    model: 'mimo-v2-omni',
    messages: [
      { role: 'user', content: [
        { type: 'text', text: '用这个声音说：你好' },
        { type: 'input_audio', input_audio: 'dGVzdA==' },
      ]},
      { role: 'assistant', content: '你好' },
    ],
    max_tokens: 500,
  });
  
  await testAPI(conn, 'TTS + reference_audio', {
    model: 'mimo-v2-tts',
    messages: [{ role: 'assistant', content: '克隆音色测试' }],
    reference_audio: 'dGVzdA==',
    max_tokens: 500,
  });
  
  await testAPI(conn, 'TTS + voice_description', {
    model: 'mimo-v2-tts',
    messages: [{ role: 'assistant', content: '描述音色测试' }],
    voice_description: '温柔的中年男性声音，语气亲切',
    max_tokens: 500,
  });
  
  // === Omni 模型（多模态）===
  console.log('\n── 4. Omni 多模态测试 ──');
  
  await testAPI(conn, 'omni TTS', {
    model: 'mimo-v2-omni',
    messages: [{ role: 'assistant', content: '你好，Omni 模型' }],
    modalities: ['audio'],
    max_tokens: 500,
  });
  
  await testAPI(conn, 'omni + text', {
    model: 'mimo-v2-omni',
    messages: [{ role: 'user', content: '请说：你好世界' }],
    max_tokens: 200,
  });
  
  // === 试图发现 /audio 端点 ===
  console.log('\n── 5. 探索其他端点 ──');
  const r1 = await runCommand(conn, `curl -s --max-time 5 "${BASE}/audio/speech" -H "Authorization: Bearer ${KEY}" -H "Content-Type: application/json" -d '{"model":"mimo-v2-tts","input":"test"}' 2>&1 | head -c 200`);
  console.log('/audio/speech:', (r1.stdout||r1.stderr).slice(0,100));
  
  const r2 = await runCommand(conn, `curl -s --max-time 5 "${BASE}/audio/voices" -H "Authorization: Bearer ${KEY}" 2>&1 | head -c 200`);
  console.log('/audio/voices:', (r2.stdout||r2.stderr).slice(0,100));
  
  const r3 = await runCommand(conn, `curl -s --max-time 5 "${BASE}/voices" -H "Authorization: Bearer ${KEY}" 2>&1 | head -c 200`);
  console.log('/voices:', (r3.stdout||r3.stderr).slice(0,100));
  
  // === 尝试列出所有音色 ===
  console.log('\n── 6. 可用的音色 ──');
  // Try different voice names
  for (const voice of ['default', 'male', 'female', 'zh-male', 'zh-female', 'alloy', 'echo', 'fable', 'onyx', 'nova', 'shimmer', 'coral', 'sage']) {
    const r = await runCommand(conn, `curl -s --max-time 10 "${BASE}/chat/completions" -H "Authorization: Bearer ${KEY}" -H "Content-Type: application/json" -d '{"model":"mimo-v2-tts","messages":[{"role":"assistant","content":"test"}],"voice":"${voice}","max_tokens":200}' 2>&1 | head -c 200`);
    const resp = (r.stdout||r.stderr||'').trim();
    const ok = resp.includes('"audio"');
    const err = resp.includes('"error"') ? (resp.match(/"message":"([^"]+)"/)||['',''])[1] : '';
    if (ok) console.log(`  ✅ voice="${voice}" → 有效`);
    else if (err) console.log(`  ❌ voice="${voice}" → ${err.slice(0,80)}`);
    else console.log(`  ⬜ voice="${voice}" → ${resp.slice(0,60)}`);
  }
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
