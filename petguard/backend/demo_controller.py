"""
Demo 模拟器 — Scripted Demo Controller

黑客松关键模块：没有真实摄像头和麦克风时，
用预设剧本驱动整个系统，展示完整闭环。

5 分钟 Demo 剧本：

  时间轴 (相对时间)    场景                        系统状态
  ─────────────────────────────────────────────────────
  0:00 - 1:00         豆包在窗台上安稳睡觉           😴 SLEEPING
  1:00 - 1:30         豆包醒来，正常散步喝水         🔍 EXPLORING / EATING
  1:30 - 2:00         开始出现踱步行为               🟡 MILD_ANXIETY
  2:00 - 2:30         踱步加剧＋呜咽声                🟠 MODERATE_ANXIETY → ⚠️ WARNING
  2:30                   → 手机收到告警推送            🔴 强提醒
  2:30 - 3:00         主人点击"语音安抚"              📢 播放主人语音
  3:00 - 3:30         豆包听到声音，踱步减缓           🟡 焦虑回落
  3:30 - 4:00         豆包逐渐安静下来                 😌 回归休息
  4:00 - 4:30         豆包重新入睡                     😴 SLEEPING
  4:30 - 5:00         系统生成今日照护日报             📊 报告展示

用法：
  1. 启动后端：python main.py
  2. 打开前端 Dashboard
  3. 通过 WebSocket /ws/demo 发送 {"action":"start"} 启动 Demo
  4. 或直接调用 REST 接口启动自动播放
"""

import asyncio
import time
import json
from typing import Optional
from dataclasses import dataclass, field

from state_machine import StateInferenceEngine, MultiModalInput


@dataclass
class DemoScene:
    """Demo 场景步骤"""
    offset_sec: float       # 从 Demo 开始的时间偏移（秒）
    duration_sec: float     # 此场景持续时间
    behavior: str           # 视觉行为标签
    audio: str              # 音频标签
    activity_level: float   # 0-1
    description: str        # 场景描述（展示给观众）
    
    # 特殊标记
    trigger_alert: bool = False       # 是否触发告警
    trigger_intervention: bool = False # 是否模拟安抚
    intervention_effect: str = None   # effective / ineffective


# ═══════════════════════════════════════════════════════════
# Demo 剧本定义
# ═══════════════════════════════════════════════════════════

DEMO_SCRIPT: list[DemoScene] = [
    # 阶段1：安稳睡眠 (0-60s)
    DemoScene(0, 30, "sleeping", "silent", 0.05,
              "😴 豆包在窗台上安稳睡觉，呼吸平稳"),
    DemoScene(30, 30, "sleeping", "purring", 0.05,
              "😴 豆包睡得很香，发出满足的呼噜声"),
    
    # 阶段2：正常活动 (60-90s)
    DemoScene(60, 15, "resting", "silent", 0.15,
              "😌 豆包醒来，伸了个懒腰"),
    DemoScene(75, 15, "walking", "silent", 0.3,
              "🚶 豆包在房间里随意走动"),
    
    # 阶段3：开始踱步 — 第一波焦虑信号 (90-120s)
    DemoScene(90, 15, "pacing", "silent", 0.5,
              "🟡 豆包开始来回踱步..."),
    DemoScene(105, 15, "pacing", "whining", 0.55,
              "🟡 踱步持续中，伴有轻微呜咽声"),
    
    # 阶段4：焦虑加剧 — 触发告警 (120-150s)
    DemoScene(120, 10, "pacing", "whining", 0.6,
              "🟠 踱步频率增加，呜咽声变大",
              trigger_alert=True),
    DemoScene(130, 10, "pacing", "howling", 0.7,
              "🔴 持续性踱步 + 嚎叫 — 典型分离焦虑症状"),
    DemoScene(140, 10, "pacing", "howling", 0.75,
              "🔴 系统判定：中度焦虑，持续 5 分钟+，推送告警",
              trigger_alert=True),
    
    # 阶段5：主人安抚 (150-180s)
    DemoScene(150, 5, "pacing", "howling", 0.7,
              "📱 主人手机收到告警 → 点击「语音安抚」",
              trigger_intervention=True),
    DemoScene(155, 5, "pacing", "whining", 0.5,
              "📢 摄像头播放主人声音：「豆包乖，爸爸很快回来...」"),
    DemoScene(160, 10, "resting", "whining", 0.3,
              "👂 豆包听到主人声音，停下脚步，耳朵竖起"),
    DemoScene(170, 10, "resting", "silent", 0.2,
              "😌 踱步停止，豆包蹲坐下来"),
    
    # 阶段6：回归平静 — 安抚有效 (180-240s)
    DemoScene(180, 15, "resting", "silent", 0.15,
              "✅ 安抚有效 — 豆包逐渐安静"),
    DemoScene(195, 15, "grooming", "purring", 0.1,
              "🐱 豆包开始梳理毛发（猫的自我安抚行为）"),
    DemoScene(210, 15, "resting", "purring", 0.08,
              "😌 豆包回到窗台，安静休息"),
    DemoScene(225, 15, "sleeping", "purring", 0.05,
              "💤 豆包重新入睡"),
    
    # 阶段7：持续稳定 (240-300s)
    DemoScene(240, 30, "sleeping", "silent", 0.05,
              "😴 豆包安稳睡觉中"),
    DemoScene(270, 30, "sleeping", "silent", 0.05,
              "📊 系统生成今日照护日报..."),
]


# ═══════════════════════════════════════════════════════════
# Demo 控制器
# ═══════════════════════════════════════════════════════════

class DemoController:
    """
    Demo 控制器
    
    负责：
    1. 按剧本时间线推进场景
    2. 每个场景周期性地向推理引擎发送模拟数据
    3. 处理安抚干预
    """
    
    def __init__(self, inference_engine: StateInferenceEngine):
        self.engine = inference_engine
        self.is_running = False
        self.current_scene = 0
        self.elapsed_time = 0.0
        self._start_time: Optional[float] = None
        self._task: Optional[asyncio.Task] = None
        self._pet_id = "demo-cat-001"
        self._pet_name = "豆包"
        self._species = "cat"
        
        # 回调：场景切换时调用
        self.on_scene_change = None
        self.on_alert = None
        self.on_intervention = None
    
    async def start(self):
        """启动 Demo"""
        if self.is_running:
            return
        
        self.is_running = True
        self.current_scene = 0
        self.elapsed_time = 0.0
        self._start_time = time.time()
        self._task = asyncio.create_task(self._run_script())
        print("🎬 Demo 已启动")
    
    async def stop(self):
        """停止 Demo"""
        self.is_running = False
        if self._task:
            self._task.cancel()
        print("🎬 Demo 已停止")
    
    async def reset(self):
        """重置 Demo"""
        await self.stop()
        self.current_scene = 0
        self.elapsed_time = 0.0
        self._start_time = None
    
    async def fast_forward(self, seconds: float):
        """快进指定秒数"""
        if not self.is_running:
            return
        self.elapsed_time += seconds
        # 更新当前场景指针
        self._update_scene_pointer()
    
    def _update_scene_pointer(self):
        """根据已流逝时间更新场景指针"""
        cumulative = 0.0
        for i, scene in enumerate(DEMO_SCRIPT):
            if self.elapsed_time < cumulative + scene.duration_sec:
                if i != self.current_scene:
                    self.current_scene = i
                    if self.on_scene_change:
                        self.on_scene_change(scene)
                return
            cumulative += scene.duration_sec
        # 超出剧本范围
        self.current_scene = len(DEMO_SCRIPT) - 1
    
    async def _run_script(self):
        """核心：按剧本循环运行"""
        self._start_time = time.time()
        scene_index = 0
        
        while self.is_running and scene_index < len(DEMO_SCRIPT):
            scene = DEMO_SCRIPT[scene_index]
            self.current_scene = scene_index
            
            print(f"  🎬 [{scene.offset_sec:.0f}s] {scene.description}")
            
            # 该场景内周期性发送数据（每秒 2 次，模拟推理频率）
            steps = max(1, int(scene.duration_sec * 2))
            step_delay = scene.duration_sec / steps
            
            for step in range(steps):
                if not self.is_running:
                    return
                
                # 构造推理输入
                mm_input = MultiModalInput(
                    timestamp=time.time(),
                    behavior=scene.behavior,
                    audio=scene.audio,
                    activity_level=scene.activity_level,
                    behavior_confidence=0.92,
                    audio_confidence=0.88,
                )
                
                # 送入推理引擎
                result = self.engine.infer(
                    pet_id=self._pet_id,
                    input_data=mm_input,
                    pet_name=self._pet_name,
                    species=self._species,
                )
                
                # 触发特效
                if scene.trigger_alert and step == 0:
                    if self.on_alert:
                        self.on_alert(scene)
                
                if scene.trigger_intervention and step == 0:
                    self.engine.record_intervention(self._pet_id, "owner_voice")
                    if self.on_intervention:
                        self.on_intervention(scene)
                    
                    # 模拟安抚后检查效果
                    asyncio.create_task(self._simulate_intervention_effect())
                
                await asyncio.sleep(step_delay)
            
            scene_index += 1
        
        print("🎬 Demo 剧本播放完毕")
        self.is_running = False
    
    async def _simulate_intervention_effect(self):
        """模拟安抚效果：几秒后将效果标记为 effective"""
        await asyncio.sleep(10)
        effect = self.engine.check_intervention_effect(self._pet_id)
        print(f"  ✅ 安抚效果检查: {effect}")


# ═══════════════════════════════════════════════════════════
# 独立运行（调试用）
# ═══════════════════════════════════════════════════════════

if __name__ == "__main__":
    from state_machine import get_inference_engine
    
    async def test():
        engine = get_inference_engine()
        controller = DemoController(engine)
        
        def on_scene(scene):
            print(f"     → 场景切换: {scene.description}")
        
        def on_alert(scene):
            print(f"     ⚠️ 告警触发: {scene.description}")
        
        def on_intervene(scene):
            print(f"     📢 安抚触发: {scene.description}")
        
        controller.on_scene_change = on_scene
        controller.on_alert = on_alert
        controller.on_intervention = on_intervene
        
        await controller.start()
        
        # 运行 60 秒
        await asyncio.sleep(60)
        
        # 获取当前状态
        snapshot = engine.build_snapshot("demo-cat-001", "豆包")
        print(f"\n当前状态: {snapshot.state_display}")
        print(f"当日告警: {snapshot.today_alerts}")
        
        await controller.stop()
    
    asyncio.run(test())
