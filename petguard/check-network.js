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
  
  console.log('🔍 检查网络配置...\n');
  
  // Public IP
  const pubIp = await runCommand(conn, 'curl -s ifconfig.me 2>/dev/null || curl -s ip.sb 2>/dev/null || echo "unknown"');
  console.log('🌐 公网 IP:', pubIp.stdout || pubIp.stderr);
  
  // Network interfaces
  const iface = await runCommand(conn, "ip addr show 2>/dev/null | grep -E 'inet ' | grep -v 127.0.0.1");
  console.log('\n📡 网卡 IP:');
  console.log(iface.stdout || iface.stderr);
  
  // Check iptables
  const fw = await runCommand(conn, 'iptables -L INPUT -n 2>/dev/null | head -10 || echo "no iptables"');
  console.log('\n🔥 防火墙:');
  console.log(fw.stdout || fw.stderr);
  
  // Check if ports are accessible from outside
  const extCheck = await runCommand(conn, 'curl -s --connect-timeout 3 http://$(curl -s ifconfig.me):8765/api/status/demo-cat-001 2>&1 || echo "not reachable"');
  console.log('\n🔌 外部可达性 (8765):');
  console.log(extCheck.stdout || extCheck.stderr);
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
