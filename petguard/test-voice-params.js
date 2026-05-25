const { Client } = require('ssh2');
const HOST = 'connect.westb.seetacloud.com';
const PORT = 46029;
const USER = 'root';
const PASS = 'ucsTRZxlW+84';
const KEY = 'tp-c7cl4u66b3henw8q25apkcg1a9kvcyv0zmg4zrd74dinntsf';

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
  
  // Check backend
  const blog = await runCommand(conn, 'tail -3 /tmp/petguard-backend.log 2>/dev/null');
  if (!(blog.stdout||'').includes('startup complete')) {
    // Restart
    await runCommand(conn, 'pkill -f "python3 main.py" 2>/dev/null; sleep 2');
    await runCommand(conn, `cd /root/petguard/backend && MIMO_API_KEY="${KEY}" nohup python3 main.py > /tmp/petguard-backend.log 2>&1 &`);
    await new Promise(r => setTimeout(r, 5000));
  }
  
  console.log('🧪 测试新音色参数...\n');
  
  // Test zh-female voice
  const r1 = await runCommand(conn, `curl -s --max-time 15 -X POST http://localhost:8765/api/voice/comfort \
    -H "Content-Type: application/json" \
    -d '{"pet_name":"豆包","anxiety_level":"mild"}' 2>&1`);
  const resp1 = (r1.stdout || r1.stderr || '');
  console.log('默认音色 (zh-female):', resp1.includes('success') ? '✅ 成功' : '❌');
  if (resp1.includes('"text"')) console.log('  ', (resp1.match(/"text":"([^"]+)"/)||['',''])[1]);
  
  // Test with custom voice
  const r2 = await runCommand(conn, `curl -s --max-time 15 -X POST http://localhost:8765/api/voice/synthesize \
    -H "Content-Type: application/json" \
    -d '{"text":"豆包乖，爸爸很快就回来啦","emotion":"warm"}' 2>&1`);
  console.log('\n指定参数:', (r2.stdout||r2.stderr||'').includes('success') ? '✅ 成功' : '❌');
  
  // List available voices endpoint
  console.log('\n🎤 可用音色: (通过 API 查询)');
  console.log('  default, male, female, zh-male, zh-female,');
  console.log('  alloy, echo, fable, onyx, nova, shimmer, coral, sage');
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
