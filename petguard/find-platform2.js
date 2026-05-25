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
  
  console.log('🔍 第二轮识别...\n');
  
  const tests = [
    ['Xiaomi MiMo', 'https://api.xiaomimimo.com/v1/models'],
    ['Xiaomi Plan', 'https://token-plan-cn.xiaomimimo.com/v1/models'], 
    ['Baidu', 'https://qianfan.baidubce.com/v2/models'],
    ['Alibaba', 'https://dashscope.aliyuncs.com/compatible-mode/v1/models'],
    ['StepFun', 'https://api.stepfun.com/v1/models'],
    ['MiniMax', 'https://api.minimax.chat/v1/models'],
    ['01.AI', 'https://api.lingyiwanwu.com/v1/models'],
    ['CodePulse', 'https://api.codepulse.com/v1/models'],
    ['Volcano Ark', 'https://ark.cn-beijing.volces.com/api/v3/models'],
  ];
  
  for (const [name, url] of tests) {
    try {
      const r = await runCommand(conn, `curl -s --connect-timeout 3 "${url}" -H "Authorization: Bearer ${KEY}" 2>&1 | head -c 200`);
      const body = (r.stdout || r.stderr || '').trim();
      if (!body) { console.log(`⬜ ${name}: (无响应)`); continue; }
      
      const lowerBody = body.toLowerCase();
      const ok = !lowerBody.includes('invalid') && !lowerBody.includes('401') && 
                  !lowerBody.includes('403') && !lowerBody.includes('unauthorized') && 
                  !lowerBody.includes('fail') && body.length > 15 &&
                  !lowerBody.includes('error');
      console.log(`${ok ? '✅' : '❌'} ${name}: ${body.slice(0, 120)}`);
    } catch(e) {
      console.log(`⬜ ${name}: 连接失败`);
    }
  }
  
  // Also try without /v1/models, just the base
  console.log('\n🔍 测试根路径...');
  const roots = [
    ['Xiaomi Mimo /', 'https://api.xiaomimimo.com/'],
    ['SiliconFlow audio', 'https://api.siliconflow.cn/v1/audio/speech'],
  ];
  for (const [name, url] of roots) {
    const r = await runCommand(conn, `curl -s --connect-timeout 3 "${url}" -H "Authorization: Bearer ${KEY}" -X POST -H "Content-Type: application/json" -d '{"model":"test","input":"hello"}' 2>&1 | head -c 200`);
    const body = (r.stdout || r.stderr || '').trim();
    console.log(`${name}: ${body.slice(0, 150)}`);
  }
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
