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
  
  console.log('🧪 TTS with assistant role...\n');
  
  // Format 1: User text + assistant audio request
  const r1 = await runCommand(conn, `curl -s --connect-timeout 15 "${BASE}/chat/completions" \
    -H "Authorization: Bearer ${KEY}" \
    -H "Content-Type: application/json" \
    -d '{"model":"mimo-v2-tts","messages":[{"role":"user","content":"生成以下文本的语音"},{"role":"assistant","content":"豆包乖，爸爸很快就回来了"},{"role":"user","content":"请用温柔的语气朗读上面这句话"}],"max_tokens":200}' 2>&1 | head -c 600`);
  console.log('格式1:');
  console.log((r1.stdout || r1.stderr).slice(0, 500));
  
  // Format 2: Simpler — just user says what to speak
  const r2 = await runCommand(conn, `curl -s --connect-timeout 15 "${BASE}/chat/completions" \
    -H "Authorization: Bearer ${KEY}" \
    -H "Content-Type: application/json" \
    -d '{"model":"mimo-v2-tts","messages":[{"role":"assistant","content":"豆包乖，爸爸很快就回来啦"}],"max_tokens":200}' 2>&1 | head -c 600`);
  console.log('\n格式2 (assistant only):');
  console.log((r2.stdout || r2.stderr).slice(0, 500));
  
  // Format 3: The input field approach
  const r3 = await runCommand(conn, `curl -s --connect-timeout 15 "${BASE}/chat/completions" \
    -H "Authorization: Bearer ${KEY}" \
    -H "Content-Type: application/json" \
    -d '{"model":"mimo-v2-tts","input":"豆包乖，爸爸很快就回来啦"}' 2>&1 | head -c 600`);
  console.log('\n格式3 (input field):');
  console.log((r3.stdout || r3.stderr).slice(0, 500));
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
