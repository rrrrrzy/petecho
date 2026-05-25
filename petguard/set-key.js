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
  
  const API_KEY = 'sk-cp-l-Dbor3NZi2uopq5FWlWbxpJImWNmK2XdjplhbbUoPSITpcIwO-Jr-be0MWWj6b9gHUoAIhlL6yYA6CSSRBnzL8fMhYGznYOcEKS9v1LT_RyG_DUolx3aRw';
  
  // 1. Set API key
  console.log('🔑 设置 API Key...');
  await runCommand(conn, `export MIMO_API_KEY="${API_KEY}"`);
  
  // 2. Kill and restart backend with the key
  console.log('🔄 重启后端...');
  await runCommand(conn, 'pkill -f "python3 main.py" 2>/dev/null; sleep 2; echo done');
  
  // Start with API key in environment
  await runCommand(conn, `cd /root/petguard/backend && MIMO_API_KEY="${API_KEY}" nohup python3 main.py > /tmp/petguard-backend.log 2>&1 &`);
  
  await new Promise(r => setTimeout(r, 4000));
  
  // 3. Check backend
  const blog = await runCommand(conn, 'tail -5 /tmp/petguard-backend.log 2>/dev/null');
  console.log('📋 后端:');
  console.log(blog.stdout || blog.stderr);
  
  // 4. Test voice API — 先用一个已知的测试文本试 TTS
  console.log('\n🧪 测试语音合成 (简单文本)...');
  const test = await runCommand(conn, `curl -s -X POST http://localhost:8765/api/voice/synthesize \
  -H "Content-Type: application/json" \
  -d '{"voice_id":"test","text":"豆包乖，爸爸很快就回来了","speed":0.9,"emotion":"gentle"}' 2>&1`);
  console.log((test.stdout || test.stderr).slice(0, 500));
  
  // 5. Also check if /v1/models works (OpenAI compatible check)
  console.log('\n🔍 检查 API 连通性...');
  const check = await runCommand(conn, `curl -s https://api.xiaomimimo.com/v1/models -H "Authorization: Bearer ${API_KEY}" 2>&1 | head -c 200`);
  console.log(check.stdout || check.stderr);
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
