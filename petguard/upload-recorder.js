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
  
  console.log('📤 上传 VoiceRecorder...');
  await new Promise((r, rej) => sftp.fastPut('petguard/frontend/components/VoiceRecorder.tsx', '/root/petguard/frontend/components/VoiceRecorder.tsx', e => e ? rej(e) : r()));
  await new Promise((r, rej) => sftp.fastPut('petguard/frontend/components/VoicePanel.tsx', '/root/petguard/frontend/components/VoicePanel.tsx', e => e ? rej(e) : r()));
  console.log(' ✅');
  
  // Frontend auto-reloads with Next.js dev mode, no restart needed
  console.log('\n🌐 前端会自动热更新。手机刷新页面即可看到声纹录制功能。');
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
