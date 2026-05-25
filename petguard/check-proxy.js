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
  
  console.log('🔍 检查 API 代理...\n');
  
  // Test direct backend
  const direct = await runCommand(conn, 'curl -s http://localhost:8765/api/voice/train/mode');
  console.log('直接后端:', (direct.stdout||direct.stderr).slice(0, 100));
  
  // Test through Next.js proxy (port 3000)
  const proxy = await runCommand(conn, 'curl -s http://localhost:3000/api/voice/train/mode');
  console.log('通过前端代理:', (proxy.stdout||proxy.stderr).slice(0, 100));
  
  // Check Next.js config
  const config = await runCommand(conn, 'cat /root/petguard/frontend/next.config.js');
  console.log('\nnext.config.js:', (config.stdout||config.stderr).slice(0, 300));
  
  // Check if frontend is running
  const ps = await runCommand(conn, 'ps aux | grep "next dev" | grep -v grep');
  console.log('\nNext.js 进程:', ps.stdout || '(无)');
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
