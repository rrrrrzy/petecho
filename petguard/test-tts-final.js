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
  
  console.log('🧪 测试 TTS 安抚语音...\n');
  
  const r = await runCommand(conn, `curl -s --max-time 20 -X POST http://localhost:8765/api/voice/comfort \
    -H "Content-Type: application/json" \
    -d '{"pet_name":"豆包","anxiety_level":"moderate","custom_text":"豆包乖，爸爸很快就回来啦"}' 2>&1`);
  
  const resp = (r.stdout || r.stderr || '').trim();
  
  if (resp.includes('"success":true') && resp.includes('"audio_base64"')) {
    console.log('✅ TTS 成功！');
    const text = (resp.match(/"text":"([^"]+)"/) || ['',''])[1];
    const dur = (resp.match(/"duration_sec":([\d.]+)/) || ['',''])[1];
    const audioLen = (resp.match(/"audio_base64":"([^"]+)"/) || ['',''])[1].length;
    console.log(`   文本: "${text}"`);
    console.log(`   时长: ${dur} 秒`);
    console.log(`   音频: ${audioLen} 字符 base64`);
    console.log(`   格式: ${(resp.match(/"audio_format":"([^"]+)"/) || ['',''])[1]}`);
  } else {
    console.log('❌ 失败:');
    console.log(resp.slice(0, 400));
  }
  
  // Test voice status
  const status = await runCommand(conn, 'curl -s http://localhost:8765/api/voice/status');
  console.log('\n📡 语音服务:', (status.stdout || status.stderr));
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
