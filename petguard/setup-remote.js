const { Client } = require('ssh2');

const HOST = 'connect.westb.seetacloud.com';
const PORT = 46029;
const USER = 'root';
const PASS = 'ucsTRZxlW+84';

function runCommand(conn, cmd, timeout = 120000) {
  return new Promise((resolve, reject) => {
    conn.exec(cmd, (err, stream) => {
      if (err) return reject(err);
      let out = '', errOut = '';
      stream.on('data', (d) => { out += d.toString(); process.stdout.write(d); });
      stream.stderr.on('data', (d) => { errOut += d.toString(); process.stderr.write(d); });
      stream.on('close', () => resolve({ stdout: out, stderr: errOut }));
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
  
  console.log('✅ SSH 已连接\n');
  
  // Step 1: Install Python3 + pip
  console.log('📦 [1/5] 安装 Python3...\n');
  await runCommand(conn, 'apt-get update -qq && apt-get install -y -qq python3 python3-pip python3-venv 2>&1');
  
  // Step 2: Install Node.js 18
  console.log('\n📦 [2/5] 安装 Node.js...\n');
  await runCommand(conn, 'curl -fsSL https://deb.nodesource.com/setup_18.x | bash - 2>&1 && apt-get install -y nodejs 2>&1');
  
  // Step 3: Verify
  console.log('\n📋 [3/5] 验证环境...\n');
  await runCommand(conn, 'python3 --version && node --version && npm --version');
  
  // Step 4: Install Python deps
  console.log('\n📦 [4/5] 安装 Python 依赖...\n');
  await runCommand(conn, 'pip3 install fastapi uvicorn websockets pydantic 2>&1');
  
  console.log('\n✅ 环境安装完成！');
  conn.end();
}

main().catch(e => console.error('❌', e.message));
