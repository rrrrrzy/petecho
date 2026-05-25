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
  
  // Quick status
  const ports = await runCommand(conn, 'ss -tlnp 2>/dev/null | grep -E "3000|8765"');
  console.log('📡 端口:');
  console.log(ports.stdout || ports.stderr || '(none)');
  
  const procs = await runCommand(conn, 'ps aux | grep -E "next|python3 main" | grep -v grep');
  console.log('\n🔧 进程:');
  console.log(procs.stdout || procs.stderr);
  
  const flog = await runCommand(conn, 'tail -10 /tmp/petguard-frontend.log 2>/dev/null');
  console.log('\n📋 前端日志:');
  console.log(flog.stdout || flog.stderr);
  
  const blog = await runCommand(conn, 'tail -5 /tmp/petguard-backend.log 2>/dev/null');
  console.log('\n📋 后端日志:');
  console.log(blog.stdout || blog.stderr);
  
  // Test binding
  const test = await runCommand(conn, 'curl -s -o /dev/null -w "%{http_code}" http://0.0.0.0:3000 2>&1');
  console.log('\n🌐 0.0.0.0:3000 HTTP:', test.stdout || test.stderr);
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
