const { Client } = require('ssh2');

const HOST = 'connect.westb.seetacloud.com';
const PORT = 46029;
const USER = 'root';
const PASS = 'ucsTRZxlW+84';
const REMOTE_DIR = '/root/petguard';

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
  
  console.log('✅ SSH 已连接\n');
  
  // Check backend
  const ports = await runCommand(conn, 'ss -tlnp 2>/dev/null | grep -E "8765|3000" || echo "no services running"');
  console.log('📡 端口:');
  console.log(ports.stdout || ports.stderr || '(none)');
  
  // Check backend log
  const backendLog = await runCommand(conn, 'tail -20 /tmp/petguard-backend.log 2>/dev/null || echo "no log yet"');
  console.log('\n📋 后端日志:');
  console.log(backendLog.stdout || backendLog.stderr);
  
  // Check frontend log
  const frontendLog = await runCommand(conn, 'tail -10 /tmp/petguard-frontend.log 2>/dev/null || echo "no log yet"');
  console.log('\n📋 前端日志:');
  console.log(frontendLog.stdout || frontendLog.stderr);
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
