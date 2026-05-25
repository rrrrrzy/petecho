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
      stream.on('close', () => resolve({ stdout: out, stderr: errOut }));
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
  
  // Kill any existing processes on ports 8765 and 3000
  console.log('🧹 清理旧进程...');
  await runCommand(conn, 'pkill -f "python3 main.py" 2>/dev/null; pkill -f "next dev" 2>/dev/null; sleep 1; echo "done"');
  
  // Start backend
  console.log('🚀 启动后端 (FastAPI :8765)...');
  await runCommand(conn, `cd ${REMOTE_DIR}/backend && nohup python3 main.py > /tmp/petguard-backend.log 2>&1 & sleep 3 && echo "backend started"`);
  
  // Check backend
  const backendCheck = await runCommand(conn, 'curl -s http://localhost:8765/docs 2>&1 | head -3 || echo "backend not ready"');
  console.log('后端状态:', backendCheck.stdout.slice(0, 100) || 'checking...');
  
  // Start frontend
  console.log('\n🌐 启动前端 (Next.js :3000)...');
  await runCommand(conn, `cd ${REMOTE_DIR}/frontend && nohup npm run dev > /tmp/petguard-frontend.log 2>&1 & sleep 5 && echo "frontend started"`);
  
  // Check frontend
  const frontendCheck = await runCommand(conn, 'curl -s -o /dev/null -w "%{http_code}" http://localhost:3000 2>&1 || echo "not ready"');
  console.log('前端状态:', frontendCheck.stdout);
  
  // Check ports
  console.log('\n📡 端口监听状态:');
  const ports = await runCommand(conn, 'ss -tlnp | grep -E "8765|3000"');
  console.log(ports.stdout || '(checking...)');
  
  console.log('\n✅ 服务启动完成！');
  console.log('   🔗 查看后端日志: tail -f /tmp/petguard-backend.log');
  console.log('   🔗 查看前端日志: tail -f /tmp/petguard-frontend.log');
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
