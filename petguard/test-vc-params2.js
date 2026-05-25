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
  const r = await runCommand(conn, `curl -s --max-time 15 "${BASE}/chat/completions" -H "Authorization: Bearer ${KEY}" -H "Content-Type: application/json" -d '${payload}' 2>&1 | head -c 500`);
  const resp = (r.stdout || r.stderr || '').trim();
  const hasAudio = resp.includes('"audio"');
  const err = resp.match(/"message":"([^"]+)"/);
  const sign = hasAudio ? '✅' : err ? '❌' : '⬜';
  if (sign !== '✅') console.log(`${sign} ${label}: ${err ? err[1].slice(0,80) : resp.slice(0,80)}`);
  else console.log(`${sign} ${label}`);
  return hasAudio;
}

async function main() {
  const conn = new Client();
  await new Promise((resolve, reject) => {
    conn.on('ready', resolve);
    conn.on('error', reject);
    conn.connect({ host: HOST, port: PORT, username: USER, password: PASS });
  });
  
  console.log('🔬 mimo-v2.5-tts-voiceclone — 参数名探针\n');
  
  const MODEL = 'mimo-v2.5-tts-voiceclone';
  
  // Round 1: Audio as base64 string params
  console.log('── 音频参数名测试 ──');
  const audioParams = ['audio', 'input_audio', 'ref_audio', 'reference', 'sample', 'clip', 'recording', 'voice_sample', 'source_audio', 'target_audio', 'speech', 'wav', 'waveform'];
  for (const p of audioParams) {
    const body = { model: MODEL, messages: [{ role: 'assistant', content: '测试' }], max_tokens: 200 };
    body[p] = 'dGVzdA==';
    await test(conn, p, body);
  }
  
  // Round 2: Nested audio params
  console.log('\n── 嵌套格式测试 ──');
  const nestedTests = [
    ['audio.data', { audio: { data: 'dGVzdA==' } }],
    ['audio.base64', { audio: { base64: 'dGVzdA==' } }],
    ['audio.url', { audio: { url: 'https://example.com/v.wav' } }],
    ['input.audio', { input: { audio: 'dGVzdA==' } }],
    ['reference.audio', { reference: { audio: 'dGVzdA==' } }],
    ['voice.sample', { voice: { sample: 'dGVzdA==' } }],
    ['tts.reference', { tts: { reference_audio: 'dGVzdA==' } }],
  ];
  for (const [label, nested] of nestedTests) {
    const body = { model: MODEL, messages: [{ role: 'assistant', content: '测试' }], max_tokens: 200, ...nested };
    await test(conn, label, body);
  }
  
  // Round 3: URL-based
  console.log('\n── URL 格式测试 ──');
  const urlTests = [
    ['audio_url str', { audio_url: 'https://example.com/v.wav' }],
    ['voice_url', { voice_url: 'https://example.com/v.wav' }],
    ['sample_url', { sample_url: 'https://example.com/v.wav' }],
  ];
  for (const [label, extra] of urlTests) {
    const body = { model: MODEL, messages: [{ role: 'assistant', content: '测试' }], max_tokens: 200, ...extra };
    await test(conn, label, body);
  }
  
  // Round 4: Message content as array with audio type
  console.log('\n── content 数组格式 ──');
  const arrayFormats = [
    ['audio type', [{ type: 'audio', data: 'dGVzdA==' }]],
    ['input_audio type', [{ type: 'input_audio', input_audio: 'dGVzdA==' }]],
    ['audio_url type', [{ type: 'audio_url', audio_url: 'https://example.com/v.wav' }]],
    ['reference_audio type', [{ type: 'reference_audio', data: 'dGVzdA==' }]],
  ];
  for (const [label, content] of arrayFormats) {
    const body = { 
      model: MODEL, 
      messages: [
        { role: 'user', content: content },
        { role: 'assistant', content: '克隆后语音' },
      ], 
      max_tokens: 200,
    };
    await test(conn, label, body);
  }
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
