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
  
  console.log('🔍 调试后端...\n');
  
  // Check Python syntax
  const syntax = await runCommand(conn, 'cd /root/petguard/backend && python3 -c "import state_machine; print(\'state_machine OK\')" 2>&1');
  console.log('state_machine:', syntax.stdout || syntax.stderr);
  
  const syntax2 = await runCommand(conn, 'cd /root/petguard/backend && python3 -c "import demo_controller; print(\'demo_controller OK\')" 2>&1');
  console.log('demo_controller:', syntax2.stdout || syntax2.stderr);
  
  const syntax3 = await runCommand(conn, 'cd /root/petguard/backend && python3 -c "import baseline; print(\'baseline OK\')" 2>&1');
  console.log('baseline:', syntax3.stdout || syntax3.stderr);
  
  // Test inference
  console.log('\n🧪 测试推理...');
  const test = await runCommand(conn, `cd /root/petguard/backend && python3 -c "
from state_machine import get_inference_engine, MultiModalInput
import time
e = get_inference_engine()
r = e.infer('demo-cat-001', MultiModalInput(timestamp=time.time(), behavior='sleeping', audio='silent', activity_level=0.05, behavior_confidence=0.9, audio_confidence=0.9), pet_name='豆包', species='cat')
print('State:', r.state.value)
print('Alert:', r.alert_level.value)
print('Anxiety:', r.anxiety_score)
" 2>&1`);
  console.log(test.stdout || test.stderr);
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
