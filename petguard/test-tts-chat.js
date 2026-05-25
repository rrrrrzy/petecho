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
  const BASE = 'https://token-plan-cn.xiaomimimo.com/v1';
  
  console.log('🧪 尝试用 Chat API 调用 TTS...\n');
  
  // Try TTS model via chat completions
  const ttsChat = await runCommand(conn, `curl -s --connect-timeout 10 "${BASE}/chat/completions" \
    -H "Authorization: Bearer ${KEY}" \
    -H "Content-Type: application/json" \
    -d '{"model":"mimo-v2-tts","messages":[{"role":"user","content":"生成语音：你好豆包"}],"max_tokens":50}' 2>&1 | head -c 500`);
  console.log('TTS via Chat:');
  console.log((ttsChat.stdout || ttsChat.stderr).slice(0, 400));
  
  // Try with different parameters
  const tts2 = await runCommand(conn, `curl -s --connect-timeout 10 "${BASE}/chat/completions" \
    -H "Authorization: Bearer ${KEY}" \
    -H "Content-Type: application/json" \
    -d '{"model":"mimo-v2-tts","modalities":["audio"],"audio":{"voice":"default","format":"mp3"},"messages":[{"role":"user","content":"你好"}]}' 2>&1 | head -c 500`);
  console.log('\nTTS with audio params:');
  console.log((tts2.stdout || tts2.stderr).slice(0, 400));
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
