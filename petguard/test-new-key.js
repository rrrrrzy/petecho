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
  
  const KEY = 'tp-c7cl4u66b3henw8q25apkcg1a9kvcyv0zmg4zrd74dinntsf';
  
  console.log('🔑 测试新 Key...\n');
  
  // Test Xiaomi MiMo token-plan endpoint
  const tests = [
    ['MiMo TokenPlan Models', 'https://token-plan-cn.xiaomimimo.com/v1/models'],
    ['MiMo API Models', 'https://api.xiaomimimo.com/v1/models'],
    ['MiMo TokenPlan TTS', 'https://token-plan-cn.xiaomimimo.com/v1/audio/speech', 'POST', '{"model":"mimo-tts-2.5","input":"你好","voice":"default"}'],
    ['SiliconFlow Models', 'https://api.siliconflow.cn/v1/models'],
    ['SiliconFlow TTS', 'https://api.siliconflow.cn/v1/audio/speech', 'POST', '{"model":"FunAudioLLM/CosyVoice2-0.5B","input":"你好"}'],
  ];
  
  for (const t of tests) {
    const [name, url, method = 'GET', body = ''] = t;
    const curlCmd = method === 'POST' 
      ? `curl -s --connect-timeout 5 "${url}" -H "Authorization: Bearer ${KEY}" -H "Content-Type: application/json" -d '${body}' 2>&1 | head -c 300`
      : `curl -s --connect-timeout 5 "${url}" -H "Authorization: Bearer ${KEY}" 2>&1 | head -c 300`;
    
    const r = await runCommand(conn, curlCmd);
    const resp = (r.stdout || r.stderr || '').trim();
    const ok = resp.length > 20 && !resp.toLowerCase().includes('invalid') && !resp.includes('401');
    console.log(`${ok ? '✅' : '❌'} ${name}:`);
    console.log(`   ${resp.slice(0, 200)}\n`);
  }
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
