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
  const sftp = await new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => err ? reject(err) : resolve(sftp));
  });
  
  console.log('📤 上传更新文件...');
  await new Promise((r, rej) => sftp.fastPut('petguard/backend/mimo_voice.py', '/root/petguard/backend/mimo_voice.py', e => e ? rej(e) : r()));
  await new Promise((r, rej) => sftp.fastPut('petguard/backend/main.py', '/root/petguard/backend/main.py', e => e ? rej(e) : r()));
  await new Promise((r, rej) => sftp.fastPut('petguard/frontend/app/page.tsx', '/root/petguard/frontend/app/page.tsx', e => e ? rej(e) : r()));
  await new Promise((r, rej) => sftp.fastPut('petguard/frontend/components/VoicePanel.tsx', '/root/petguard/frontend/components/VoicePanel.tsx', e => e ? rej(e) : r()));
  console.log(' ✅');
  
  // Restart backend with API key
  console.log('🔄 重启后端 (带 API Key)...');
  await runCommand(conn, 'pkill -f "python3 main.py" 2>/dev/null; sleep 2; echo done');
  await runCommand(conn, `cd /root/petguard/backend && MIMO_API_KEY="${KEY}" nohup python3 main.py > /tmp/petguard-backend.log 2>&1 &`);
  
  await new Promise(r => setTimeout(r, 5000));
  
  // Test TTS
  console.log('\n🧪 测试安抚语音...');
  const test = await runCommand(conn, `curl -s -X POST http://localhost:8765/api/voice/comfort \
    -H "Content-Type: application/json" \
    -d '{"pet_name":"豆包","anxiety_level":"mild","custom_text":"乖，爸爸很快回来"}' 2>&1`);
  
  const resp = (test.stdout || test.stderr || '').trim();
  if (resp.includes('"success":true')) {
    console.log('✅ TTS 成功！');
    // Extract audio length
    const match = resp.match(/"duration_sec":([\d.]+)/);
    if (match) console.log(`   音频时长: ${match[1]} 秒`);
    console.log(`   文本: ${(resp.match(/"text":"([^"]+)"/) || ['',''])[1]}`);
  } else {
    console.log('响应:', resp.slice(0, 300));
  }
  
  // Check voice status
  const status = await runCommand(conn, 'curl -s http://localhost:8765/api/voice/status');
  console.log('\n📡 语音服务状态:', (status.stdout || status.stderr).slice(0, 200));
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
