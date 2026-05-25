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
  
  console.log('🔧 设置端口转发: 6006→3000, 6008→8765\n');
  
  // Method 1: use socat if available, or iptables
  // Try iptables first
  console.log('尝试 iptables...');
  const ipt1 = await runCommand(conn, 'iptables -t nat -A PREROUTING -p tcp --dport 6006 -j REDIRECT --to-port 3000 2>&1');
  console.log('6006→3000:', ipt1.stdout || ipt1.stderr || 'ok');
  
  const ipt2 = await runCommand(conn, 'iptables -t nat -A PREROUTING -p tcp --dport 6008 -j REDIRECT --to-port 8765 2>&1');
  console.log('6008→8765:', ipt2.stdout || ipt2.stderr || 'ok');
  
  // If iptables doesn't work (container env), use socat
  console.log('\n备用方案: socat...');
  const socat1 = await runCommand(conn, 'which socat 2>/dev/null || apt-get install -y -qq socat 2>&1 | tail -2');
  console.log(socat1.stdout || socat1.stderr || 'socat installed');
  
  // Start socat forwarders in background
  await runCommand(conn, 'pkill -f "socat.*6006" 2>/dev/null; pkill -f "socat.*6008" 2>/dev/null; sleep 1; echo cleaned');
  await runCommand(conn, 'nohup socat TCP-LISTEN:6006,fork,reuseaddr TCP:localhost:3000 > /dev/null 2>&1 &');
  await runCommand(conn, 'nohup socat TCP-LISTEN:6008,fork,reuseaddr TCP:localhost:8765 > /dev/null 2>&1 &');
  console.log('socat forwarders 已启动');
  
  // Also try: just bind Node directly to 6006 instead of 3000
  // Simpler: use iptables or socat
  
  // Verify
  await new Promise(r => setTimeout(r, 2000));
  
  console.log('\n📡 验证端口...');
  const ports = await runCommand(conn, 'ss -tlnp 2>/dev/null | grep -E "6006|6008|3000|8765" || netstat -tlnp 2>/dev/null | grep -E "6006|6008|3000|8765"');
  console.log(ports.stdout || ports.stderr || '(checking)');
  
  // Test local access via mapped ports
  const test6006 = await runCommand(conn, 'curl -s -o /dev/null -w "HTTP %{http_code}" http://localhost:6006 2>&1');
  console.log('localhost:6006 →', test6006.stdout || test6006.stderr);
  
  const test6008 = await runCommand(conn, 'curl -s http://localhost:6008/api/status/demo-cat-001 2>&1 | head -1');
  console.log('localhost:6008 →', test6008.stdout || test6008.stderr);
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
