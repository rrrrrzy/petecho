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
  
  console.log('🧪 测试 MiMo API 直连...\n');
  
  // Test directly with curl to the MiMo API
  const apiKey = 'sk-cp-l-Dbor3NZi2uopq5FWlWbxpJImWNmK2XdjplhbbUoPSITpcIwO-Jr-be0MWWj6b9gHUoAIhlL6yYA6CSSRBnzL8fMhYGznYOcEKS9v1LT_RyG_DUolx3aRw';
  
  // Test 1: Check models endpoint (OpenAI compatible)
  console.log('1️⃣ 检查 API 连通性...');
  const models = await runCommand(conn, `curl -s --connect-timeout 5 https://api.xiaomimimo.com/v1/models -H "Authorization: Bearer ${apiKey}" 2>&1 | head -c 300`);
  console.log(models.stdout || models.stderr || '(无响应)');
  
  // Test 2: Try TTS endpoint  
  console.log('\n2️⃣ 测试 TTS 端点...');
  const tts = await runCommand(conn, `curl -s --connect-timeout 10 https://api.xiaomimimo.com/v1/audio/speech \
  -H "Authorization: Bearer ${apiKey}" \
  -H "Content-Type: application/json" \
  -d '{"model":"mimo-tts-2.5","input":"你好豆包","voice":"default","response_format":"mp3"}' 2>&1 | head -c 300`);
  console.log(tts.stdout || tts.stderr || '(无响应)');
  
  // Test 3: Try alternative base URL
  console.log('\n3️⃣ 测试备用 Base URL...');
  const alt = await runCommand(conn, `curl -s --connect-timeout 5 https://token-plan-cn.xiaomimimo.com/v1/models -H "Authorization: Bearer ${apiKey}" 2>&1 | head -c 200`);
  console.log(alt.stdout || alt.stderr || '(无响应)');
  
  // Test 4: Check env variable in backend
  console.log('\n4️⃣ 检查后端环境变量...');
  const env = await runCommand(conn, 'cat /proc/$(pgrep -f "python3 main.py" | head -1)/environ 2>/dev/null | tr "\\0" "\\n" | grep MIMO');
  console.log(env.stdout || '(no MIMO_KEY found in env)');
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
