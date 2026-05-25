#!/usr/bin/env python3
"""PetGuard Demo 启动脚本 — 通过 HTTP API 驱动 Demo"""
import os
os.environ['PYTHONUNBUFFERED'] = '1'
import time
import json
import urllib.request

# Demo 剧本：时间偏移(秒), 行为, 声音, 活动强度, 描述
DEMO_SCRIPT = [
    # 阶段1：安稳睡眠 (0-60s)
    (0, "sleeping", "silent", 0.05, "😴 豆包在窗台上安稳睡觉"),
    (10, "sleeping", "purring", 0.05, "😴 豆包发出满足的呼噜声"),
    (20, "sleeping", "silent", 0.05, "😴 持续安睡"),
    (30, "sleeping", "purring", 0.05, "😴 睡得很香"),
    (40, "sleeping", "silent", 0.05, "😴 呼吸平稳"),
    (50, "sleeping", "silent", 0.05, "😴 深度睡眠中"),
    
    # 阶段2：醒来活动 (60-90s)
    (60, "resting", "silent", 0.15, "😌 豆包醒来，伸懒腰"),
    (70, "walking", "silent", 0.3, "🚶 在房间里随意走动"),
    (80, "eating", "silent", 0.25, "🍽 吃了几口猫粮"),
    
    # 阶段3：开始踱步 — 焦虑信号 (90-120s)
    (90, "pacing", "silent", 0.5, "🟡 开始来回踱步..."),
    (100, "pacing", "whining", 0.55, "🟡 踱步持续，伴有轻微呜咽"),
    (110, "pacing", "whining", 0.6, "🟠 踱步频率增加，呜咽声变大"),
    
    # 阶段4：焦虑加剧 — 触发告警 (120-150s)
    (120, "pacing", "whining", 0.65, "🟠 持续性踱步+呜咽 — 焦虑升级"),
    (130, "pacing", "howling", 0.7, "🔴 踱步+嚎叫 — 典型分离焦虑症状"),
    (140, "pacing", "howling", 0.75, "🔴 系统判定：中度焦虑，推送告警！"),
    
    # 阶段5：主人安抚 (150-180s)
    (150, "pacing", "howling", 0.7, "📱 手机收到告警 → 主人点击「语音安抚」"),
    (155, "pacing", "whining", 0.5, "📢 摄像头播放主人声音：「豆包乖，爸爸很快回来...」"),
    (160, "resting", "whining", 0.3, "👂 豆包听到主人声音，停下脚步"),
    (170, "resting", "silent", 0.2, "😌 踱步停止，豆包蹲坐下来"),
    
    # 阶段6：回归平静 — 安抚有效 (180-240s)
    (180, "resting", "silent", 0.15, "✅ 安抚有效 — 豆包逐渐安静"),
    (195, "grooming", "purring", 0.1, "🐱 豆包开始梳理毛发（猫的自我安抚行为）"),
    (210, "resting", "purring", 0.08, "😌 回到窗台，安静休息"),
    (225, "sleeping", "purring", 0.05, "💤 豆包重新入睡"),
    
    # 阶段7：持续稳定 (240-300s)
    (240, "sleeping", "silent", 0.05, "😴 安稳睡觉中"),
    (260, "sleeping", "silent", 0.05, "😴 深度睡眠"),
    (280, "sleeping", "silent", 0.05, "📊 系统生成今日照护日报..."),
]

def run_demo():
    API_BASE = "http://localhost:8765"
    PET_ID = "demo-cat-001"
    
    print("🎬 PetGuard Demo 启动")
    print(f"📡 API: {API_BASE}")
    print(f"🐱 宠物: {PET_ID} (豆包)")
    print(f"⏱️  剧本时长: ~300 秒\n")
    
    start_time = time.time()
    
    for offset, behavior, audio, activity, desc in DEMO_SCRIPT:
        # 计算需要等待的时间
        target_time = start_time + offset
        wait_time = max(0, target_time - time.time())
        if wait_time > 0:
            time.sleep(wait_time)
        
        # 发送推理数据
        payload = json.dumps({
            "behavior": behavior,
            "audio": audio,
            "activity_level": activity,
            "behavior_confidence": 0.92,
            "audio_confidence": 0.88,
            "pet_name": "豆包",
            "species": "cat",
        }).encode("utf-8")
        
        try:
            req = urllib.request.Request(
                f"{API_BASE}/api/infer/{PET_ID}",
                data=payload,
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=5) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                state = data.get("result", {}).get("state", "?")
                alert = data.get("result", {}).get("alert_level", "?")
                anxiety = data.get("result", {}).get("anxiety_score", 0)
                
                alert_icon = "🔴" if alert == "critical" else "🟠" if alert == "warning" else "🟢"
                print(f"  [{offset:3d}s] {desc}", flush=True)
                print(f"          → {state} | {alert_icon} {alert} | 焦虑 {anxiety:.0%}", flush=True)
        except Exception as e:
            print(f"  [{offset:3d}s] ⚠️ API 调用失败: {e}")
    
    print(f"\n✅ Demo 剧本完成！总耗时: {time.time() - start_time:.0f} 秒")

if __name__ == "__main__":
    run_demo()
