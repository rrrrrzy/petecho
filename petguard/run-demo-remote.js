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
  
  // Upload run_demo.py
  const sftp = await new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => err ? reject(err) : resolve(sftp));
  });
  
  console.log('📤 上传 Demo 启动脚本...');
  await new Promise((resolve, reject) => {
    sftp.fastPut('petguard/run_demo.py', '/root/petguard/run_demo.py', (err) => {
      if (err) return reject(err);
      resolve();
    });
  });
  console.log(' ✅');
  
  // Kill old demo
  console.log('🧹 停止旧 Demo...');
  await runCommand(conn, 'pkill -f "run_demo.py" 2>/dev/null; sleep 1; echo done');
  
  // Start demo in background
  console.log('🚀 启动 Demo 剧本...');
  // Use a simpler approach: run via bash with proper redirection
  await runCommand(conn, 'cd /root/petguard && nohup python3 run_demo.py > /tmp/petguard-demo.log 2>&1 &');
  
  console.log('⏳ 等待 10 秒让 Demo 跑起来...');
  await new Promise(r => setTimeout(r, 10000));
  
  // Check demo log
  const demoLog = await runCommand(conn, 'cat /tmp/petguard-demo.log 2>/dev/null');
  console.log('\n📋 Demo 日志:');
  console.log(demoLog.stdout || demoLog.stderr || '(empty)');
  
  // API status
  const status = await runCommand(conn, 'curl -s http://localhost:8765/api/status/demo-cat-001');
  console.log('\n📊 当前状态:');
  console.log(status.stdout || status.stderr);
  
  // Report
  const report = await runCommand(conn, 'curl -s "http://localhost:8765/api/report/demo-cat-001" 2>&1 | python3 -m json.tool 2>/dev/null | head -30 || curl -s "http://localhost:8765/api/report/demo-cat-001"');
  console.log('\n📋 照护日报:');
  console.log((report.stdout || report.stderr || '').slice(0, 800));
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
