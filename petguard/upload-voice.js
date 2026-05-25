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
  
  console.log('📤 上传 MiMo 语音模块...');
  
  // Upload mimo_voice.py
  await new Promise((resolve, reject) => {
    sftp.fastPut('petguard/backend/mimo_voice.py', '/root/petguard/backend/mimo_voice.py', (err) => {
      if (err) return reject(err); resolve();
    });
  });
  
  // Upload main.py (with voice endpoints)
  await new Promise((resolve, reject) => {
    sftp.fastPut('petguard/backend/main.py', '/root/petguard/backend/main.py', (err) => {
      if (err) return reject(err); resolve();
    });
  });
  
  // Upload frontend files
  await new Promise((resolve, reject) => {
    sftp.fastPut('petguard/frontend/app/page.tsx', '/root/petguard/frontend/app/page.tsx', (err) => {
      if (err) return reject(err); resolve();
    });
  });
  
  await new Promise((resolve, reject) => {
    sftp.fastPut('petguard/frontend/components/VoicePanel.tsx', '/root/petguard/frontend/components/VoicePanel.tsx', (err) => {
      if (err) return reject(err); resolve();
    });
  });
  
  console.log(' ✅\n');
  
  // Restart backend
  console.log('🔄 重启后端...');
  await runCommand(conn, 'pkill -f "python3 main.py" 2>/dev/null; sleep 2; echo done');
  await runCommand(conn, 'cd /root/petguard/backend && nohup python3 main.py > /tmp/petguard-backend.log 2>&1 &');
  
  // Wait and check
  await new Promise(r => setTimeout(r, 4000));
  
  const blog = await runCommand(conn, 'tail -10 /tmp/petguard-backend.log 2>/dev/null');
  console.log('📋 后端日志:');
  console.log(blog.stdout || blog.stderr);
  
  // Test voice endpoint
  const test = await runCommand(conn, 'curl -s http://localhost:8765/api/voice/profiles 2>&1');
  console.log('\n🔊 语音 API 测试:');
  console.log(test.stdout || test.stderr);
  
  // Check frontend
  const fe = await runCommand(conn, 'curl -s -o /dev/null -w "HTTP %{http_code}" http://localhost:3000 2>&1');
  console.log('\n🌐 前端: ' + (fe.stdout || fe.stderr));
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
