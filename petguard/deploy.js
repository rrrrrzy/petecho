const { Client } = require('ssh2');

const HOST = 'connect.westb.seetacloud.com';
const PORT = 46029;
const USER = 'root';
const PASS = 'ucsTRZxlW+84';

function runCommand(conn, cmd) {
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
  
  const checks = [
    ['OS', 'cat /etc/os-release 2>/dev/null | head -2'],
    ['Python3', 'which python3 && python3 --version'],
    ['Pip', 'which pip3 || which pip'],
    ['Node', 'which node && node --version'],
    ['NPM', 'which npm && npm --version'],
    ['Disk', 'df -h / | tail -1'],
    ['RAM', 'free -h | grep Mem'],
    ['CPU', 'nproc'],
    ['Port 8765', 'ss -tlnp | grep 8765 || echo "port 8765 free"'],
    ['Port 3000', 'ss -tlnp | grep 3000 || echo "port 3000 free"'],
  ];
  
  for (const [label, cmd] of checks) {
    try {
      const r = await runCommand(conn, cmd);
      console.log(`[${label}] ${r.stdout || r.stderr || '(empty)'}`);
    } catch (e) {
      console.log(`[${label}] ERROR: ${e.message}`);
    }
  }
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
