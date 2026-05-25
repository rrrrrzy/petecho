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
  
  // Quick wait (demo has been running for a while now)
  console.log('⏳ 等待 15 秒...\n');
  await new Promise(r => setTimeout(r, 15000));
  
  // Status
  const status = await runCommand(conn, 'curl -s http://localhost:8765/api/status/demo-cat-001');
  console.log('📊 当前状态:');
  console.log(status.stdout || status.stderr);
  
  // Snapshot
  const snapshot = await runCommand(conn, 'curl -s "http://localhost:8765/api/snapshot/demo-cat-001" 2>&1');
  console.log('\n📸 状态快照 (截取):');
  const snap = snapshot.stdout || snapshot.stderr;
  console.log(snap.slice(0, 600));
  
  // Demo log
  const log = await runCommand(conn, 'head -30 /tmp/petguard-demo.log 2>/dev/null');
  console.log('\n📋 Demo 输出:');
  console.log(log.stdout || log.stderr || '(buffered)');
  
  // Report
  const report = await runCommand(conn, 'curl -s "http://localhost:8765/api/report/demo-cat-001" 2>&1');
  console.log('\n📋 日报摘要:');
  const r = report.stdout || report.stderr;
  if (r.length > 100) {
    try {
      const j = JSON.parse(r);
      console.log(JSON.stringify({
        state: j.summary?.dominant_state,
        alerts: j.summary?.total_alerts,
        interventions: j.summary?.total_interventions,
        assessment: j.overall_assessment?.slice(0, 100)
      }, null, 2));
    } catch(e) {
      console.log(r.slice(0, 500));
    }
  } else {
    console.log(r);
  }
  
  conn.end();
}

main().catch(e => console.error('❌', e.message));
