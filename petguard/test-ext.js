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
  
  console.log('🔍 外部访问测试...\n');
  
  // Test from within server to the AutoDL proxy
  const ext1 = await runCommand(conn, 'curl -s -o /dev/null -w "HTTP %{http_code}" --connect-timeout 5 https://u843382-0ajm-cce7482d.westb.seetacloud.com:8443 2>&1');
  console.log('外部 HTTPS(6006):', ext1.stdout || ext1.stderr);
  
  const ext2 = await runCommand(conn, 'curl -s -o /dev/null -w "HTTP %{http_code}" --connect-timeout 5 http://u843382-0ajm-cce7482d.westb.seetacloud.com:8443 2>&1');
  console.log('外部 HTTP(6006):', ext2.stdout || ext2.stderr);
  
  // Try without port
  const ext3 = await runCommand(conn, 'curl -s -o /dev/null -w "HTTP %{http_code}" --connect-timeout 5 https://u843382-0ajm-cce7482d.westb.seetacloud.com 2>&1');
  console.log('外部 HTTPS(无端口):', ext3.stdout || ext3.stderr);
  
  // Check if there's a port config file  
  const portInfo = await runCommand(conn, 'ls -la /tmp/autodl* 2>/dev/null; cat /tmp/autodl_port 2>/dev/null; cat /root/.autodl_port 2>/dev/null; echo done');
  console.log('\n端口文件:', portInfo.stdout || portInfo.stderr);
  
  // Check proxy
  console.log('\n📌 请确认 AutoDL 控制台中「自定义服务」状态为已开启');
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
