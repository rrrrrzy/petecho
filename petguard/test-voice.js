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
  
  // Test voice endpoints
  console.log('🔊 测试语音 API...\n');
  
  const profiles = await runCommand(conn, 'curl -s http://localhost:8765/api/voice/profiles');
  console.log('GET /api/voice/profiles:');
  console.log(profiles.stdout || profiles.stderr);
  
  const comfort = await runCommand(conn, 'curl -s -X POST http://localhost:8765/api/voice/comfort -H "Content-Type: application/json" -d \'{"pet_name":"豆包","anxiety_level":"mild"}\'');
  console.log('\nPOST /api/voice/comfort:');
  console.log((comfort.stdout || comfort.stderr).slice(0, 300));
  
  // Check backend imported mimo_voice correctly
  const import_check = await runCommand(conn, 'cd /root/petguard/backend && python3 -c "from mimo_voice import MiMoVoiceClient; print(\'OK\'); c=MiMoVoiceClient(); print(type(c))" 2>&1');
  console.log('\n📦 Import test:');
  console.log(import_check.stdout || import_check.stderr);
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
