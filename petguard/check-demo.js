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
  
  // Demo log
  const demoLog = await runCommand(conn, 'cat /tmp/petguard-demo.log 2>/dev/null || echo "no demo log"');
  console.log('📋 Demo 日志:');
  console.log(demoLog.stdout || demoLog.stderr);
  
  // API status
  const status = await runCommand(conn, 'curl -s http://localhost:8765/api/status/demo-cat-001');
  console.log('\n📊 当前状态:');
  console.log(status.stdout || status.stderr);
  
  // Processes
  const procs = await runCommand(conn, 'ps aux | grep -E "python3|node" | grep -v grep');
  console.log('\n🔧 运行进程:');
  console.log(procs.stdout || procs.stderr);
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
