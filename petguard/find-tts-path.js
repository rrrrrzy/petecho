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
  
  const KEY = 'tp-c7cl4u66b3henw8q25apkcg1a9kvcyv0zmg4zrd74dinntsf';
  const BASE = 'https://token-plan-cn.xiaomimimo.com/v1';
  
  console.log('🔍 寻找 TTS 端点路径...\n');
  
  // Try different paths
  const paths = [
    '/audio/speech',
    '/audio/generations', 
    '/audio/transcriptions',
    '/tts',
    '/speech',
    '/v1/audio/speech',
    '/chat/completions',  // LLM endpoint to confirm API works
  ];
  
  for (const path of paths) {
    const r = await runCommand(conn, `curl -s --connect-timeout 5 "${BASE}${path}" \
      -H "Authorization: Bearer ${KEY}" \
      -H "Content-Type: application/json" \
      -X POST \
      -d '{"model":"mimo-v2-tts","input":"你好"}' 2>&1 | head -c 250`);
    const body = (r.stdout || r.stderr || '').trim();
    if (!body) { console.log(`⬜ ${path}: 无响应`); continue; }
    const ok = !body.includes('404') && !body.includes('Not Found');
    console.log(`${ok ? '✅' : '❌'} ${path}: ${body.slice(0, 150)}`);
  }
  
  // Also test chat completions API
  console.log('\n🧪 测试 Chat API (验证 key 能用)...');
  const chat = await runCommand(conn, `curl -s --connect-timeout 10 "${BASE}/chat/completions" \
    -H "Authorization: Bearer ${KEY}" \
    -H "Content-Type: application/json" \
    -d '{"model":"mimo-v2-pro","messages":[{"role":"user","content":"说你好"}],"max_tokens":20}' 2>&1 | head -c 400`);
  console.log((chat.stdout || chat.stderr).slice(0, 300));
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
