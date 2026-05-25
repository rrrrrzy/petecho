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
  
  console.log('🔌 测试后端 API...\n');
  
  // Test status endpoint
  const status = await runCommand(conn, 'curl -s http://localhost:8765/api/status/demo-cat-001');
  console.log('GET /api/status/demo-cat-001:');
  console.log(status.stdout || status.stderr);
  
  // Test snapshot
  const snapshot = await runCommand(conn, 'curl -s "http://localhost:8765/api/snapshot/demo-cat-001?pet_name=豆包"');
  console.log('\nGET /api/snapshot/demo-cat-001:');
  console.log((snapshot.stdout || snapshot.stderr).slice(0, 500));
  
  // Test frontend
  const frontend = await runCommand(conn, 'curl -s -o /dev/null -w "HTTP %{http_code}" http://localhost:3000');
  console.log('\n🌐 前端首页: ' + (frontend.stdout || frontend.stderr));
  
  const petshop = await runCommand(conn, 'curl -s -o /dev/null -w "HTTP %{http_code}" http://localhost:3000/pet-shop');
  console.log('🌐 宠物店页: ' + (petshop.stdout || petshop.stderr));
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
