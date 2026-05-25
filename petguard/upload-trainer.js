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
  
  const KEY = 'tp-c7cl4u66b3henw8q25apkcg1a9kvcyv0zmg4zrd74dinntsf';
  
  console.log('📤 上传所有更新文件...');
  const files = [
    'petguard/backend/voice_trainer.py',
    'petguard/backend/main.py',
    'petguard/frontend/components/VoiceRecorder.tsx',
    'petguard/frontend/components/VoicePanel.tsx',
  ];
  for (const f of files) {
    const remotePath = '/root/' + f.replace('petguard/', 'petguard/');
    await new Promise((r, rej) => sftp.fastPut(f, remotePath, e => e ? rej(e) : r()));
    process.stdout.write('.');
  }
  console.log(' ✅');
  
  // Restart backend
  console.log('🔄 重启后端...');
  await runCommand(conn, 'pkill -f "python3 main.py" 2>/dev/null; sleep 2');
  await runCommand(conn, `cd /root/petguard/backend && MIMO_API_KEY="${KEY}" nohup python3 main.py > /tmp/petguard-backend.log 2>&1 &`);
  
  await new Promise(r => setTimeout(r, 5000));
  
  // Test training mode
  const mode = await runCommand(conn, 'curl -s http://localhost:8765/api/voice/train/mode');
  console.log('\n🧠 训练模式:', (mode.stdout || mode.stderr));
  
  // Test training API
  const trainTest = await runCommand(conn, `curl -s -X POST http://localhost:8765/api/voice/train \
    -H "Content-Type: application/json" \
    -d '{"audio_base64":"dGVzdA==","pet_id":"demo-cat-001","prompt_text":"测试"}' 2>&1`);
  console.log('\n🧪 训练 API 测试:');
  const resp = (trainTest.stdout || trainTest.stderr || '').slice(0, 200);
  console.log(resp);
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
