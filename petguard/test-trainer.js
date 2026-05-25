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
  
  console.log('🧪 测试训练 API...\n');
  
  const mode = await runCommand(conn, 'curl -s http://localhost:8765/api/voice/train/mode');
  console.log('训练模式:', (mode.stdout || mode.stderr));
  
  const train = await runCommand(conn, 'curl -s -X POST http://localhost:8765/api/voice/train -H "Content-Type: application/json" -d \'{"audio_base64":"dGVzdA==","pet_id":"demo-cat-001"}\'');
  console.log('\n启动训练:', (train.stdout || train.stderr));
  
  // Wait and check status
  await new Promise(r => setTimeout(r, 3000));
  const jobId = JSON.parse(train.stdout || '{}').job_id;
  if (jobId) {
    const status = await runCommand(conn, `curl -s http://localhost:8765/api/voice/train/status/${jobId}`);
    console.log(`\n训练状态 (${jobId}):`, (status.stdout || status.stderr));
  }
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
