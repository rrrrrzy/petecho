const { Client } = require('ssh2');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const HOST = 'connect.westb.seetacloud.com';
const PORT = 46029;
const USER = 'root';
const PASS = 'ucsTRZxlW+84';
const REMOTE_DIR = '/root/petguard';

async function runCommand(conn, cmd, timeout = 120000) {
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

async function uploadDir(sftp, localDir, remoteDir) {
  const entries = fs.readdirSync(localDir, { withFileTypes: true });
  for (const entry of entries) {
    const localPath = path.join(localDir, entry.name);
    const remotePath = remoteDir + '/' + entry.name;
    
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '.next') continue;
      await new Promise((resolve, reject) => {
        sftp.mkdir(remotePath, (err) => {
          if (err && err.code !== 4) return reject(err); // 4 = already exists
          resolve();
        });
      });
      await uploadDir(sftp, localPath, remotePath);
    } else {
      await new Promise((resolve, reject) => {
        sftp.fastPut(localPath, remotePath, (err) => {
          if (err) return reject(err);
          resolve();
        });
      });
      process.stdout.write('.');
    }
  }
}

async function main() {
  const conn = new Client();
  
  await new Promise((resolve, reject) => {
    conn.on('ready', resolve);
    conn.on('error', reject);
    conn.connect({ host: HOST, port: PORT, username: USER, password: PASS });
  });
  
  console.log('✅ SSH 已连接\n');
  
  // Create remote directory
  console.log('📁 创建远程目录...\n');
  await runCommand(conn, `mkdir -p ${REMOTE_DIR}/backend ${REMOTE_DIR}/frontend`);
  
  // Upload backend files via SFTP
  console.log('📤 上传后端文件...\n');
  const sftp = await new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => err ? reject(err) : resolve(sftp));
  });
  
  const backendFiles = ['baseline.py', 'state_machine.py', 'demo_controller.py', 'main.py', 'requirements.txt'];
  for (const f of backendFiles) {
    await new Promise((resolve, reject) => {
      sftp.fastPut(`petguard/backend/${f}`, `${REMOTE_DIR}/backend/${f}`, (err) => {
        if (err) return reject(err);
        process.stdout.write('.');
        resolve();
      });
    });
  }
  console.log(' ✅\n');
  
  // Upload frontend files via SFTP
  console.log('📤 上传前端文件...');
  await uploadDir(sftp, 'petguard/frontend', `${REMOTE_DIR}/frontend`);
  console.log(' ✅\n');
  
  // Upload start scripts
  await new Promise((resolve, reject) => {
    sftp.fastPut('petguard/start.sh', `${REMOTE_DIR}/start.sh`, (err) => {
      if (err) return reject(err);
      resolve();
    });
  });
  
  // Make start.sh executable
  console.log('🔧 设置权限...\n');
  await runCommand(conn, `chmod +x ${REMOTE_DIR}/start.sh`);
  
  // Install frontend deps
  console.log('📦 安装前端依赖...\n');
  await runCommand(conn, `cd ${REMOTE_DIR}/frontend && npm install 2>&1`);
  
  console.log('\n✅ 项目部署完成！');
  console.log(`\n📋 远程路径: ${REMOTE_DIR}`);
  console.log('接下来启动服务:');
  console.log(`  ssh -p ${PORT} ${USER}@${HOST}`);
  console.log(`  cd ${REMOTE_DIR}/backend && python3 main.py &`);
  console.log(`  cd ${REMOTE_DIR}/frontend && npm run dev &`);
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
