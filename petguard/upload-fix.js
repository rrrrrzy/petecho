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
  
  const sftp = await new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => err ? reject(err) : resolve(sftp));
  });
  
  console.log('📤 上传 run_demo.py（无外部依赖版）...');
  await new Promise((resolve, reject) => {
    sftp.fastPut('petguard/run_demo.py', '/root/petguard/run_demo.py', (err) => {
      if (err) return reject(err); resolve();
    });
  });
  console.log(' ✅');
  
  console.log('✅ 已上传，依赖已消除。现在可以直接运行：');
  console.log('   ssh -p 46029 root@connect.westb.seetacloud.com');
  console.log('   cd /root/petguard && python3 run_demo.py');
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
