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
  
  console.log('📋 服务器信息:\n');
  
  const hostname = await runCommand(conn, 'hostname');
  console.log('Hostname:', hostname.stdout || hostname.stderr);
  
  const pubIp = await runCommand(conn, 'curl -s --connect-timeout 3 ifconfig.me 2>/dev/null || echo unknown');
  console.log('公网 IP:', pubIp.stdout || pubIp.stderr);
  
  // Check seetacloud env
  const env = await runCommand(conn, 'env | grep -i -E "port|url|domain|proxy|public" 2>/dev/null || echo "no env vars"');
  console.log('\n相关环境变量:', env.stdout || env.stderr);
  
  // Try to find AutoDL port mapping info
  const autoInfo = await runCommand(conn, 'cat /etc/autodl-port 2>/dev/null || cat /tmp/autodl-port 2>/dev/null || echo "no port file"');
  console.log('\nAutoDL 端口配置:', autoInfo.stdout || autoInfo.stderr);
  
  console.log('\n📌 当前容器: autodl-container-3y80s00ajm-cce7482d');
  console.log('   请在 AutoDL 控制台 → 自定义服务 查看最新端口映射 URL');
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
