const { Client } = require('ssh2');
const fs = require('fs');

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
  
  // Upload fixed state_machine.py
  const sftp = await new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => err ? reject(err) : resolve(sftp));
  });
  
  console.log('📤 上传修复后的 state_machine.py...');
  await new Promise((resolve, reject) => {
    sftp.fastPut('petguard/backend/state_machine.py', `${REMOTE_DIR}/backend/state_machine.py`, (err) => {
      if (err) return reject(err);
      resolve();
    });
  });
  console.log(' ✅\n');
  
  // Kill old backend
  console.log('🧹 停止旧后端...');
  await runCommand(conn, 'pkill -f "python3 main.py" 2>/dev/null; sleep 1; echo done');
  
  // Start backend
  console.log('🚀 启动后端...');
  await runCommand(conn, `cd ${REMOTE_DIR}/backend && nohup python3 main.py > /tmp/petguard-backend.log 2>&1 & sleep 3 && echo started`);
  
  // Check
  const ports = await runCommand(conn, 'ss -tlnp 2>/dev/null | grep -E "8765|3000"');
  console.log('\n📡 端口状态:');
  console.log(ports.stdout || '(checking)');
  
  const log = await runCommand(conn, 'tail -5 /tmp/petguard-backend.log 2>/dev/null');
  console.log('\n📋 后端日志:');
  console.log(log.stdout || log.stderr);
  
  // Test API
  const api = await runCommand(conn, 'curl -s http://localhost:8765/api/status/demo-cat-001 2>&1 | head -5');
  console.log('\n🔌 API 测试:');
  console.log(api.stdout || api.stderr || '(no response)');
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
