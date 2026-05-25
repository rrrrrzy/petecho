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
  
  const sftp = await new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => err ? reject(err) : resolve(sftp));
  });
  
  console.log('📤 上传新版 run_demo.py...');
  await new Promise((resolve, reject) => {
    sftp.fastPut('petguard/run_demo.py', '/root/petguard/run_demo.py', (err) => {
      if (err) return reject(err); resolve();
    });
  });
  console.log(' ✅');
  
  // Install aiohttp
  console.log('📦 安装 aiohttp...');
  const install = await runCommand(conn, 'pip3 install aiohttp -q 2>&1 | tail -3');
  console.log(install.stdout || install.stderr || 'done');
  
  // Kill old processes
  console.log('🧹 清理...');
  await runCommand(conn, 'pkill -f "run_demo.py" 2>/dev/null; sleep 1; echo done');
  
  // Start demo (detached properly)
  console.log('🚀 启动 Demo...');
  await runCommand(conn, 'sh -c "cd /root/petguard && python3 run_demo.py </dev/null >/tmp/petguard-demo.log 2>&1 & disown"');
  
  console.log('⏳ 等待 15 秒...');
  await new Promise(r => setTimeout(r, 15000));
  
  // Check
  const log = await runCommand(conn, 'head -20 /tmp/petguard-demo.log 2>/dev/null');
  console.log('\n📋 Demo 日志:');
  console.log(log.stdout || log.stderr || '(still empty)');
  
  const status = await runCommand(conn, 'curl -s http://localhost:8765/api/status/demo-cat-001');
  console.log('\n📊 API 状态:');
  console.log(status.stdout || status.stderr);
  
  const procs = await runCommand(conn, 'ps aux | grep run_demo | grep -v grep');
  console.log('\n🔧 Demo 进程:', procs.stdout || '(none)');
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
