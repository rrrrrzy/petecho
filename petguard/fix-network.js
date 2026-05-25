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
  
  console.log('✅ 已连接\n');
  
  // 1. Fix Next.js to bind 0.0.0.0
  console.log('🔧 修复 Next.js 监听地址...');
  const pkgJson = await runCommand(conn, 'cat /root/petguard/frontend/package.json');
  console.log('当前 scripts:', (pkgJson.stdout || '').match(/"dev":\s*"[^"]+"/)?.[0]);
  
  // Update dev script to listen on 0.0.0.0
  await runCommand(conn, `cd /root/petguard/frontend && sed -i 's/"dev": "next dev -p 3000"/"dev": "next dev -H 0.0.0.0 -p 3000"/' package.json`);
  console.log('✅ 已修改为 -H 0.0.0.0');
  
  // 2. Kill old frontend
  console.log('\n🔪 停止旧前端...');
  await runCommand(conn, 'pkill -f "next dev" 2>/dev/null; sleep 2; echo done');
  
  // 3. Restart frontend
  console.log('🚀 重启前端...');
  await runCommand(conn, 'cd /root/petguard/frontend && nohup npm run dev > /tmp/petguard-frontend.log 2>&1 &');
  
  // 4. Also fix backend to ensure it's on 0.0.0.0
  console.log('🔧 检查后端绑定...');
  const backendBind = await runCommand(conn, 'grep -n "0.0.0.0" /root/petguard/backend/main.py | head -2');
  console.log('后端绑定:', backendBind.stdout || '(checking)');
  
  // 5. Wait for restart
  console.log('⏳ 等待 5 秒...');
  await new Promise(r => setTimeout(r, 5000));
  
  // 6. Verify
  const ports = await runCommand(conn, 'ss -tlnp 2>/dev/null | grep -E "3000|8765"');
  console.log('\n📡 端口监听:');
  console.log(ports.stdout || '(无输出，尝试 curl...)');
  
  const frontend = await runCommand(conn, 'curl -s -o /dev/null -w "HTTP %{http_code}" http://localhost:3000');
  console.log('前端: ' + (frontend.stdout || frontend.stderr));
  
  const frontendExt = await runCommand(conn, 'curl -s -o /dev/null -w "HTTP %{http_code}" http://0.0.0.0:3000 2>&1');
  console.log('前端(0.0.0.0): ' + (frontendExt.stdout || frontendExt.stderr));
  
  // 7. Check if we can open firewall or use iptables
  console.log('\n🔓 尝试开放端口...');
  const ufw = await runCommand(conn, 'which ufw 2>/dev/null && ufw status 2>/dev/null || echo "no ufw"');
  console.log('UFW:', ufw.stdout || ufw.stderr);
  
  // Try to add iptables rules
  await runCommand(conn, 'iptables -I INPUT -p tcp --dport 3000 -j ACCEPT 2>/dev/null; iptables -I INPUT -p tcp --dport 8765 -j ACCEPT 2>/dev/null; echo "iptables rules added"');
  
  // Check external access
  const extTest = await runCommand(conn, 'curl -s --connect-timeout 3 http://116.172.96.119:3000 -o /dev/null -w "External HTTP %{http_code}" 2>&1 || echo "not reachable externally"');
  console.log('\n🌐 外部访问测试:');
  console.log(extTest.stdout || extTest.stderr);
  
  console.log('\n📋 前端日志:');
  const flog = await runCommand(conn, 'tail -5 /tmp/petguard-frontend.log 2>/dev/null');
  console.log(flog.stdout || flog.stderr || '(empty)');
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
