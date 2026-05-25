const { Client } = require('ssh2');
const HOST = 'connect.westb.seetacloud.com';
const PORT = 46029;
const USER = 'root';
const PASS = 'ucsTRZxlW+84';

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
  
  await new Promise((r, rej) => sftp.fastPut('petguard/fix-clone.sh', '/root/petguard/fix-clone.sh', e => e ? rej(e) : r()));
  await new Promise((r, rej) => sftp.fastPut('petguard/backend/mimo_voice.py', '/root/petguard/backend/mimo_voice.py', e => e ? rej(e) : r()));
  await new Promise((r, rej) => sftp.fastPut('petguard/backend/voice_trainer.py', '/root/petguard/backend/voice_trainer.py', e => e ? rej(e) : r()));
  await new Promise((r, rej) => sftp.fastPut('petguard/backend/main.py', '/root/petguard/backend/main.py', e => e ? rej(e) : r()));
  
  console.log('✅ 已上传全部文件');
  conn.end();
}

main().catch(e => console.error('❌', e.message));
