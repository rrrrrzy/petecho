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
  
  // Test demo directly - run 3 seconds of demo
  console.log('🧪 测试 Demo 控制器（3秒）...');
  const test = await runCommand(conn, `cd /root/petguard/backend && timeout 10 python3 -c "
import asyncio
from demo_controller import DemoController
from state_machine import get_inference_engine

async def test():
    e = get_inference_engine()
    d = DemoController(e)
    await d.start()
    await asyncio.sleep(3)
    await d.stop()
    snapshot = e.build_snapshot('demo-cat-001', '豆包')
    print('State:', snapshot.state_display)
    print('Events:', len(snapshot.recent_events))
    print('Alerts:', snapshot.today_alerts)

asyncio.run(test())
" 2>&1`);
  console.log(test.stdout || test.stderr);
  
  // Check if demo made API work
  const status = await runCommand(conn, 'curl -s http://localhost:8765/api/status/demo-cat-001');
  console.log('\n📊 API 状态（Demo 测试后）:');
  console.log(status.stdout || status.stderr);
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
