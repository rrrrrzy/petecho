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
  
  console.log('🔧 重启所有服务...\n');
  
  // Kill all old processes
  await runCommand(conn, 'pkill -f "next dev" 2>/dev/null; pkill -f "python3 main.py" 2>/dev/null; pkill socat 2>/dev/null; sleep 2; echo cleaned');
  
  // Start backend
  console.log('🚀 后端...');
  await runCommand(conn, `cd /root/petguard/backend && MIMO_API_KEY="${KEY}" nohup python3 main.py > /tmp/petguard-backend.log 2>&1 &`);
  await new Promise(r => setTimeout(r, 3000));
  
  // Start frontend
  console.log('🌐 前端...');
  await runCommand(conn, 'cd /root/petguard/frontend && nohup npm run dev > /tmp/petguard-frontend.log 2>&1 &');
  await new Promise(r => setTimeout(r, 5000));
  
  // Start socat
  console.log('🔌 socat...');
  await runCommand(conn, 'nohup socat TCP-LISTEN:6006,fork,reuseaddr TCP:localhost:3000 > /dev/null 2>&1 &');
  await runCommand(conn, 'nohup socat TCP-LISTEN:6008,fork,reuseaddr TCP:localhost:8765 > /dev/null 2>&1 &');
  await new Promise(r => setTimeout(r, 2000));
  
  // Verify
  const backend = await runCommand(conn, 'curl -s http://localhost:8765/api/voice/status');
  console.log('后端:', ((backend.stdout||'').includes('configured') ? '✅' : '❌'));
  
  const frontend = await runCommand(conn, 'curl -s -o /dev/null -w "HTTP %{http_code}" http://localhost:3000');
  console.log('前端:', (frontend.stdout||frontend.stderr));
  
  const proxy = await runCommand(conn, 'curl -s http://localhost:3000/api/voice/train/mode');
  console.log('API代理:', ((proxy.stdout||'').includes('mimo') ? '✅' : '❌ ' + (proxy.stdout||'').slice(0,80)));
  
  const ext = await runCommand(conn, 'curl -s -o /dev/null -w "HTTP %{http_code}" --connect-timeout 5 https://u843382-0ajm-cce7482d.westb.seetacloud.com:8443 2>&1');
  console.log('外部:', (ext.stdout||ext.stderr));
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
