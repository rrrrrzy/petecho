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
  
  const KEY = 'sk-cp-l-Dbor3NZi2uopq5FWlWbxpJImWNmK2XdjplhbbUoPSITpcIwO-Jr-be0MWWj6b9gHUoAIhlL6yYA6CSSRBnzL8fMhYGznYOcEKS9v1LT_RyG_DUolx3aRw';
  
  console.log('🔍 识别 API Key 归属平台...\n');
  
  const tests = [
    ['SiliconFlow', 'https://api.siliconflow.cn/v1/models'],
    ['DeepSeek', 'https://api.deepseek.com/v1/models'],
    ['ZhipuAI', 'https://open.bigmodel.cn/api/paas/v4/models'],
    ['Moonshot', 'https://api.moonshot.cn/v1/models'],
  ];
  
  for (const [name, url] of tests) {
    const r = await runCommand(conn, `curl -s --connect-timeout 3 "${url}" -H "Authorization: Bearer ${KEY}" 2>&1 | head -c 150`);
    const body = r.stdout || r.stderr || '';
    const ok = !body.includes('Invalid') && !body.includes('invalid') && !body.includes('401') && body.length > 10;
    console.log(`${ok ? '✅' : '❌'} ${name}: ${body.slice(0, 100)}`);
  }
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
