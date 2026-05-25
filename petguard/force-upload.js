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
  
  const sftp = await new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => err ? reject(err) : resolve(sftp));
  });
  
  // Upload files
  console.log('📤 上传...');
  const files = ['mimo_voice.py', 'main.py', 'voice_trainer.py'];
  for (const f of files) {
    await new Promise((r, rej) => sftp.fastPut(`petguard/backend/${f}`, `/root/petguard/backend/${f}`, e => e ? rej(e) : r()));
    process.stdout.write('.');
  }
  console.log(' ✅');
  
  // Clean pyc cache and restart
  console.log('🧹 清理缓存 + 重启...');
  await runCommand(conn, 'cd /root/petguard/backend && find . -name "*.pyc" -delete && find . -name "__pycache__" -type d -exec rm -rf {} + 2>/dev/null; pkill -f "python3 main.py" 2>/dev/null; sleep 2; echo done');
  
  // Start fresh
  console.log('🚀 启动...');
  await runCommand(conn, `cd /root/petguard/backend && MIMO_API_KEY="${KEY}" nohup python3 main.py > /tmp/petguard-backend.log 2>&1 &`);
  await new Promise(r => setTimeout(r, 5000));
  
  // Verify model name
  const status = await runCommand(conn, 'curl -s http://localhost:8765/api/voice/status');
  console.log('\n模型:', (status.stdout||status.stderr));
  
  // Quick TTS
  const tts = await runCommand(conn, `curl -s --max-time 15 -X POST http://localhost:8765/api/voice/comfort -H "Content-Type: application/json" -d '{"pet_name":"test","anxiety_level":"mild"}' 2>&1 | head -c 200`);
  console.log('TTS:', ((tts.stdout||tts.stderr||'').includes('success') ? '✅' : (tts.stdout||tts.stderr||'').slice(0,150)));
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
