const { Client } = require('ssh2');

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
  
  console.log('🎬 启动 Demo 剧本...\n');
  
  // Start the demo via a Python one-liner that runs the demo controller
  const cmd = `cd ${REMOTE_DIR}/backend && nohup python3 -c "
import asyncio
import sys
sys.path.insert(0, '.')
from demo_controller import DemoController
from state_machine import get_inference_engine

async def main():
    engine = get_inference_engine()
    demo = DemoController(engine)
    await demo.start()
    await asyncio.sleep(300)
    print('Demo finished')

asyncio.run(main())
" > /tmp/petguard-demo.log 2>&1 & echo "demo PID: $!"`;
  
  const result = await runCommand(conn, cmd);
  console.log(result.stdout || result.stderr);
  
  // Wait a few seconds then test inference
  await new Promise(r => setTimeout(r, 5000));
  
  // Test the API after demo has run for a bit
  const status = await runCommand(conn, 'curl -s http://localhost:8765/api/status/demo-cat-001');
  console.log('\n📊 Demo 运行后的状态:');
  console.log(status.stdout || status.stderr);
  
  // Demo log
  const demoLog = await runCommand(conn, 'tail -20 /tmp/petguard-demo.log 2>/dev/null');
  console.log('\n📋 Demo 日志:');
  console.log(demoLog.stdout || demoLog.stderr || '(waiting for output)');
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
