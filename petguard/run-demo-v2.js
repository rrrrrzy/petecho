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
  
  console.log('✅ 已连接\n');
  
  // Kill old demo
  await runCommand(conn, 'pkill -f "run_demo.py" 2>/dev/null; sleep 1; echo "killed old"');
  
  // Start demo with full redirection - use setsid to fully detach
  console.log('🎬 启动 Demo (detached)...');
  await runCommand(conn, 'setsid python3 /root/petguard/run_demo.py </dev/null >/tmp/petguard-demo.log 2>&1 &');
  
  // Wait
  console.log('⏳ 等待 8 秒...');
  await new Promise(r => setTimeout(r, 8000));
  
  // Check
  const demoLog = await runCommand(conn, 'head -15 /tmp/petguard-demo.log 2>/dev/null');
  console.log('📋 Demo 日志:');
  console.log(demoLog.stdout || demoLog.stderr || '(empty)');
  
  const status = await runCommand(conn, 'curl -s http://localhost:8765/api/status/demo-cat-001');
  console.log('\n📊 API 状态:');
  console.log(status.stdout || status.stderr);
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
