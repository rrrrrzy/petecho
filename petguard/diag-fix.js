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
  
  console.log('🔍 诊断服务状态...\n');
  
  // Check socat
  const socat = await runCommand(conn, 'ps aux | grep socat | grep -v grep');
  console.log('socat 进程:', socat.stdout || '(无)');
  
  // Check ports
  const ports = await runCommand(conn, 'ss -tlnp 2>/dev/null | grep -E "6006|6008|3000|8765" || netstat -tlnp 2>/dev/null | grep -E "6006|6008|3000|8765"');
  console.log('\n端口监听:', ports.stdout || '(无)');
  
  // Test internal access
  const test3000 = await runCommand(conn, 'curl -s -o /dev/null -w "HTTP %{http_code}" http://localhost:3000 2>&1');
  console.log('\nlocalhost:3000 →', test3000.stdout || test3000.stderr);
  
  const test6006 = await runCommand(conn, 'curl -s -o /dev/null -w "HTTP %{http_code}" http://localhost:6006 2>&1');
  console.log('localhost:6006 →', test6006.stdout || test6006.stderr);
  
  const test8765 = await runCommand(conn, 'curl -s http://localhost:8765/api/voice/status 2>&1 | head -c 100');
  console.log('localhost:8765 →', test8765.stdout || test8765.stderr);
  
  // If socat is missing, restart it
  if (!(socat.stdout || '').includes('6006')) {
    console.log('\n🔧 socat 缺失，重新启动...');
    await runCommand(conn, 'pkill socat 2>/dev/null; sleep 1');
    await runCommand(conn, 'nohup socat TCP-LISTEN:6006,fork,reuseaddr TCP:localhost:3000 > /dev/null 2>&1 &');
    await runCommand(conn, 'nohup socat TCP-LISTEN:6008,fork,reuseaddr TCP:localhost:8765 > /dev/null 2>&1 &');
    await new Promise(r => setTimeout(r, 2000));
    
    const retest = await runCommand(conn, 'curl -s -o /dev/null -w "HTTP %{http_code}" http://localhost:6006 2>&1');
    console.log('修复后 6006 →', retest.stdout || retest.stderr);
  }
  
  // Also check if frontend is accessible on 0.0.0.0
  const feExt = await runCommand(conn, 'curl -s -o /dev/null -w "HTTP %{http_code}" http://0.0.0.0:3000 2>&1');
  console.log('0.0.0.0:3000 →', feExt.stdout || feExt.stderr);
  
  console.log('\n✅ 诊断完成。前端 URL: https://u843382-0ajm-cce7482d.westb.seetacloud.com:8443');
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
