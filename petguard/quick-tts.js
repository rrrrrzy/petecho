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
  
  // Quick test: basic TTS
  const r1 = await runCommand(conn, `curl -s --max-time 10 http://localhost:8765/api/voice/status 2>&1`);
  console.log('服务状态:', (r1.stdout||r1.stderr));
  
  // Quick comfort test
  const r2 = await runCommand(conn, `curl -s --max-time 15 -X POST http://localhost:8765/api/voice/comfort -H "Content-Type: application/json" -d '{"pet_name":"test","anxiety_level":"mild"}' 2>&1 | head -c 200`);
  console.log('\n普通 TTS:', (r2.stdout||r2.stderr));
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
