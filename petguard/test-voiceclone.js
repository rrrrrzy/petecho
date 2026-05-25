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

async function test(conn, label, body) {
  const payload = JSON.stringify(body).replace(/'/g, "'\\''");
  const r = await runCommand(conn, `curl -s --max-time 20 "${BASE}/chat/completions" -H "Authorization: Bearer ${KEY}" -H "Content-Type: application/json" -d '${payload}' 2>&1 | head -c 800`);
  const resp = (r.stdout || r.stderr || '').trim();
  const hasAudio = resp.includes('"audio"');
  const err = resp.match(/"message":"([^"]+)"/);
  console.log(`${hasAudio ? '✅' : err ? '❌' : '⬜'} ${label}`);
  if (err) console.log(`   ${err[1].slice(0, 120)}`);
  if (!hasAudio && !err) console.log(`   ${resp.slice(0, 200)}`);
  return resp;
}

async function main() {
  const conn = new Client();
  await new Promise((resolve, reject) => {
    conn.on('ready', resolve);
    conn.on('error', reject);
    conn.connect({ host: HOST, port: PORT, username: USER, password: PASS });
  });
  
  console.log('🔬 测试 mimo-v2.5-tts-voiceclone\n');
  
  // 1. Check if model exists
  const models = await runCommand(conn, `curl -s "${BASE}/models" -H "Authorization: Bearer ${KEY}" 2>&1 | head -c 500`);
  console.log('📋 可用模型:');
  console.log((models.stdout||models.stderr||'').slice(0, 400));
  
  // 2. Basic TTS with voiceclone model
  console.log('\n── 1. 基础 TTS ──');
  await test(conn, '默认 voiceclone', {
    model: 'mimo-v2.5-tts-voiceclone',
    messages: [{ role: 'assistant', content: '你好，这是音色克隆测试' }],
    max_tokens: 500,
  });
  
  // 3. Try voice parameter
  console.log('\n── 2. 指定音色 ──');
  await test(conn, 'voice=default', {
    model: 'mimo-v2.5-tts-voiceclone',
    messages: [{ role: 'assistant', content: '默认音色' }],
    voice: 'default',
    max_tokens: 500,
  });
  
  // 4. Reference audio — THE KEY TEST
  console.log('\n── 3. 参考音频克隆 ──');
  
  const resp4 = await test(conn, 'reference_audio 字段', {
    model: 'mimo-v2.5-tts-voiceclone',
    messages: [{ role: 'assistant', content: '用我的声音说这句话' }],
    reference_audio: 'dGVzdA==',
    max_tokens: 500,
  });
  
  // 5. Try audio in messages
  console.log('\n── 4. 消息内嵌音频 ──');
  
  await test(conn, 'input_audio in user msg', {
    model: 'mimo-v2.5-tts-voiceclone',
    messages: [
      { role: 'user', content: '请克隆这个声音' },
      { role: 'user', content: [{ type: 'input_audio', input_audio: 'dGVzdA==' }] },
      { role: 'assistant', content: '克隆后的语音' },
    ],
    max_tokens: 500,
  });
  
  await test(conn, 'audio_url in system', {
    model: 'mimo-v2.5-tts-voiceclone',
    messages: [
      { role: 'system', content: '参考音频在下面', audio_url: 'https://example.com/voice.wav' },
      { role: 'assistant', content: '克隆音色输出' },
    ],
    max_tokens: 500,
  });
  
  // 6. Try cloning params
  console.log('\n── 5. 克隆参数 ──');
  
  await test(conn, 'voice_clone + prompt_audio', {
    model: 'mimo-v2.5-tts-voiceclone',
    messages: [{ role: 'assistant', content: '克隆测试' }],
    voice_clone: true,
    prompt_audio: 'dGVzdA==',
    prompt_text: '这是参考文本',
    max_tokens: 500,
  });
  
  await test(conn, 'prompt_wav + prompt_text', {
    model: 'mimo-v2.5-tts-voiceclone',
    messages: [{ role: 'assistant', content: '克隆后说：你好' }],
    prompt_wav: 'dGVzdA==',
    prompt_text: '参考音频的文本',
    max_tokens: 500,
  });
  
  // 7. Try multimodal format
  console.log('\n── 6. 多模态格式 ──');
  
  await test(conn, 'content array with audio', {
    model: 'mimo-v2.5-tts-voiceclone',
    messages: [{
      role: 'user',
      content: [
        { type: 'text', text: '用下面的声音说：你好世界' },
        { type: 'audio', data: 'dGVzdA==' },
      ]
    }, {
      role: 'assistant', 
      content: '你好世界',
    }],
    max_tokens: 500,
  });
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
