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
  
  // GPU details
  const gpu = await runCommand(conn, 'nvidia-smi --query-gpu=name,memory.total --format=csv,noheader 2>&1');
  console.log('GPU:', (gpu.stdout || gpu.stderr));
  
  // Check if torch is in miniconda
  const conda = await runCommand(conn, 'ls /root/miniconda3/lib/python3.12/site-packages/ 2>/dev/null | grep -i torch | head -5');
  console.log('PyTorch in conda:', conda.stdout || '(none)');
  
  // Check if we can pip install
  const pip = await runCommand(conn, 'pip3 install torch torchaudio --index-url https://download.pytorch.org/whl/cu121 2>&1 | tail -5');
  console.log('PyTorch install:', (pip.stdout || pip.stderr).slice(0, 200));
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
