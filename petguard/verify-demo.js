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
  
  // Quick test: run the first 3 events with a timeout
  console.log('🧪 测试 Demo（前 3 个事件，15 秒超时）...\n');
  const test = await runCommand(conn, 'cd /root/petguard && timeout 20 python3 -c "import run_demo; run_demo.DEMO_SCRIPT=run_demo.DEMO_SCRIPT[:3]; run_demo.run_demo()" 2>&1');
  console.log(test.stdout || test.stderr);
  
  // Check if state updated
  const status = await runCommand(conn, 'curl -s http://localhost:8765/api/status/demo-cat-001');
  console.log('\n📊 推理后状态:');
  console.log(status.stdout || status.stderr);
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
