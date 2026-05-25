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
  
  console.log('🔍 检查 GPU 和 CosyVoice 环境...\n');
  
  // GPU
  const gpu = await runCommand(conn, 'nvidia-smi 2>&1 | head -16');
  console.log('🖥️ GPU:');
  console.log((gpu.stdout || gpu.stderr).slice(0, 500));
  
  // CUDA
  const cuda = await runCommand(conn, 'nvcc --version 2>&1 | head -3');
  console.log('\n🔧 CUDA:', (cuda.stdout || cuda.stderr).slice(0, 100));
  
  // Python env
  const py = await runCommand(conn, 'which python3 && python3 --version && pip3 list 2>/dev/null | grep -i torch | head -5');
  console.log('\n🐍 Python:', (py.stdout || py.stderr).slice(0, 300));
  
  // CosyVoice
  const cosy = await runCommand(conn, 'ls /root/CosyVoice-main/pretrained_models/ 2>/dev/null || echo "no CosyVoice models"');
  console.log('\n📁 CosyVoice 模型:', (cosy.stdout || cosy.stderr));
  
  // Disk space
  const disk = await runCommand(conn, 'df -h / | tail -1');
  console.log('\n💾 磁盘:', (disk.stdout || disk.stderr));
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
