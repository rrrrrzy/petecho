"""
PetGuard Backend — FastAPI + WebSocket 服务

端点设计：
  GET  /api/status/{pet_id}       — 获取当前宠物状态
  GET  /api/history/{pet_id}      — 获取时间轴历史
  GET  /api/report/{pet_id}       — 生成照护日报
  POST /api/intervene/{pet_id}    — 触发安抚干预
  WS   /ws/{pet_id}               — 实时状态推送
  WS   /ws/demo                   — Demo 模拟器控制
  GET  /api/snapshot/{pet_id}     — 完整状态快照
"""

from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from contextlib import asynccontextmanager
import asyncio
import json
import time
from typing import Dict, Optional

from state_machine import (
    get_inference_engine, StateInferenceEngine,
    MultiModalInput, PetState, AlertLevel,
)
from baseline import get_baseline_engine, BehaviorSample
from demo_controller import DemoController
from mimo_voice import get_voice_client, MiMoVoiceClient
from voice_trainer import get_trainer, VoiceTrainer

# ═══════════════════════════════════════════════════════════
# 全局状态
# ═══════════════════════════════════════════════════════════

inference_engine: StateInferenceEngine = None
baseline_engine = None
demo_controller: DemoController = None

# WebSocket 连接池：pet_id -> [WebSocket, ...]
ws_connections: Dict[str, list] = {}
# Demo WS 连接
demo_connections: list = []


@asynccontextmanager
async def lifespan(app: FastAPI):
    """应用生命周期"""
    global inference_engine, baseline_engine, demo_controller
    inference_engine = get_inference_engine()
    baseline_engine = get_baseline_engine()
    demo_controller = DemoController(inference_engine)
    
    # 初始化一个 Demo 宠物
    _init_demo_pet()
    
    print("🐾 PetGuard Backend 已启动")
    print("   WebSocket: ws://localhost:8765/ws/{pet_id}")
    print("   Demo 控制: ws://localhost:8765/ws/demo")
    print("   API 文档:  http://localhost:8765/docs")
    yield
    print("🐾 PetGuard Backend 关闭")


def _init_demo_pet():
    """初始化 Demo 宠物的基线数据"""
    profile = baseline_engine.get_or_create_profile(
        pet_id="demo-cat-001",
        pet_name="豆包",
        species="cat",
        breed="英短蓝猫"
    )
    # 预置一些"历史数据"作为已有基线
    profile.days_tracked = 7
    profile.behavior_distribution = {
        "sleeping": 0.65, "resting": 0.15, "playing": 0.08,
        "walking": 0.05, "eating": 0.04, "grooming": 0.03,
    }
    profile.audio_frequency = {"purring": 2.5, "meowing_normal": 0.3}
    profile.hourly_activity = {
        h: (0.3 if 22 <= h or h <= 6 else 0.5 if 7 <= h <= 9 else 0.2)
        for h in range(24)
    }
    profile.avg_sleep_duration_hours = 14.0
    profile.total_samples = 5000
    profile.last_updated = time.time()


# ═══════════════════════════════════════════════════════════
# FastAPI App
# ═══════════════════════════════════════════════════════════

app = FastAPI(
    title="PetGuard API",
    description="AI 宠物情绪守护系统 — 多模态状态推理与安抚平台",
    version="0.1.0-hackathon",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ═══════════════════════════════════════════════════════════
# REST API
# ═══════════════════════════════════════════════════════════

@app.get("/api/status/{pet_id}")
async def get_pet_status(pet_id: str):
    """获取宠物当前状态"""
    state = inference_engine.get_current_state(pet_id)
    if not state:
        return JSONResponse({
            "pet_id": pet_id,
            "state": "unknown",
            "message": "暂无数据，请等待首次推理完成"
        })
    return JSONResponse({
        "pet_id": state.pet_id,
        "timestamp": state.timestamp,
        "state": state.state.value,
        "alert_level": state.alert_level.value,
        "anxiety_score": state.anxiety_score,
        "active_behavior": state.active_behavior,
        "active_audio": state.active_audio,
        "state_duration_sec": state.state_duration_sec,
        "reasoning": state.reasoning,
    })


@app.get("/api/snapshot/{pet_id}")
async def get_full_snapshot(pet_id: str, pet_name: str = "未命名宠物"):
    """获取完整状态快照（前端 Dashboard 用）"""
    snapshot = inference_engine.build_snapshot(pet_id, pet_name)
    return JSONResponse({
        "pet_id": snapshot.pet_id,
        "pet_name": snapshot.pet_name,
        "timestamp": snapshot.timestamp,
        "state": snapshot.state,
        "state_display": snapshot.state_display,
        "alert_level": snapshot.alert_level,
        "anxiety_score": snapshot.anxiety_score,
        "today_summary": snapshot.today_summary,
        "today_alerts": snapshot.today_alerts,
        "today_interventions": snapshot.today_interventions,
        "recent_events": snapshot.recent_events[-30:],
        "can_intervene": snapshot.can_intervene,
        "last_intervention": snapshot.last_intervention,
    })


@app.get("/api/history/{pet_id}")
async def get_history(pet_id: str, limit: int = 50):
    """获取事件历史时间轴"""
    events = inference_engine.get_recent_events(pet_id, n=limit)
    return JSONResponse({
        "pet_id": pet_id,
        "count": len(events),
        "events": [
            {
                "timestamp": e.timestamp,
                "state": e.state.value,
                "alert_level": e.alert_level.value,
                "anxiety_score": e.anxiety_score,
                "behavior": e.active_behavior,
                "audio": e.active_audio,
                "reasoning": e.reasoning,
                "intervention_effect": e.intervention_effect,
            }
            for e in events
        ]
    })


@app.get("/api/report/{pet_id}")
async def get_daily_report(pet_id: str, pet_name: str = "未命名宠物"):
    """生成照护日报"""
    snapshot = inference_engine.build_snapshot(pet_id, pet_name)
    events = inference_engine.get_recent_events(pet_id, n=500)
    
    # 筛选今日事件
    today_start = time.time() - 86400
    today_events = [e for e in events if e.timestamp > today_start]
    
    # 异常事件
    alert_events = [
        e for e in today_events 
        if e.alert_level in (AlertLevel.WARNING, AlertLevel.CRITICAL)
    ]
    
    # 安抚记录
    interventions = [
        e for e in today_events if e.intervention_active
    ]
    
    # 生成摘要
    state_durations = {}
    for i in range(len(today_events) - 1):
        s = today_events[i].state.value
        d = today_events[i+1].timestamp - today_events[i].timestamp
        state_durations[s] = state_durations.get(s, 0) + d
    
    total = max(1, sum(state_durations.values()))
    
    return JSONResponse({
        "report_date": time.strftime("%Y-%m-%d", time.localtime()),
        "pet_id": pet_id,
        "pet_name": pet_name,
        "summary": {
            "dominant_state": max(state_durations, key=state_durations.get) if state_durations else "unknown",
            "state_breakdown": {s: round(d/total*100, 1) for s, d in state_durations.items()},
            "total_alerts": len(alert_events),
            "total_interventions": len(interventions),
            "effective_interventions": sum(
                1 for e in interventions if e.intervention_effect == "effective"
            ),
        },
        "alert_events": [
            {
                "time": time.strftime("%H:%M", time.localtime(e.timestamp)),
                "state": e.state.value,
                "behavior": e.active_behavior,
                "audio": e.active_audio,
                "duration_min": round(e.state_duration_sec / 60, 1),
                "resolved": e.intervention_effect == "effective",
            }
            for e in alert_events
        ],
        "overall_assessment": _generate_assessment(snapshot),
        "generated_at": time.time(),
    })


def _generate_assessment(snapshot) -> str:
    """生成人类可读的总体评估"""
    state = snapshot.state
    alerts = snapshot.today_alerts
    
    if state == "sleeping" and alerts == 0:
        return "今天豆包状态非常好，大部分时间在安稳睡觉，没有出现异常行为。继续保持日常照护即可。"
    elif state in ("sleeping", "resting", "playing") and alerts <= 1:
        return "豆包今天总体状态稳定，偶尔有轻微活动变化，属于正常范围。建议持续关注。"
    elif alerts >= 3:
        return "今天豆包出现多次异常行为，建议主人多加关注，留意是否有环境变化或健康问题。"
    elif state in ("mild_anxiety", "moderate_anxiety"):
        return "豆包目前处于焦虑状态，已推送提醒。建议主人远程安抚或检查家中是否有应激源。"
    elif state == "stress":
        return "⚠️ 豆包目前处于应激状态，强烈建议主人立即关注或联系附近宠物医院。"
    else:
        return "豆包今天状态尚可，系统持续监测中。"


@app.post("/api/intervene/{pet_id}")
async def trigger_intervention(pet_id: str, intervention_type: str = "owner_voice"):
    """触发安抚干预"""
    valid_types = ["owner_voice", "ai_voice", "preset_audio"]
    if intervention_type not in valid_types:
        raise HTTPException(400, f"安抚类型无效，可选：{valid_types}")
    
    result = inference_engine.record_intervention(pet_id, intervention_type)
    
    # 广播安抚事件到所有连接的客户端
    message = json.dumps({
        "type": "intervention_started",
        "pet_id": pet_id,
        "intervention_type": intervention_type,
        "timestamp": time.time(),
    })
    await _broadcast(pet_id, message)
    
    return JSONResponse({
        "status": "ok",
        "intervention_type": intervention_type,
        "message": f"已触发 {intervention_type} 安抚",
    })


@app.post("/api/infer/{pet_id}")
async def manual_inference(pet_id: str, input_data: dict):
    """手动提交推理数据（供 Demo 模拟器使用）"""
    mm_input = MultiModalInput(
        timestamp=input_data.get("timestamp", time.time()),
        behavior=input_data["behavior"],
        audio=input_data.get("audio", "silent"),
        activity_level=input_data.get("activity_level", 0.3),
        behavior_confidence=input_data.get("behavior_confidence", 0.9),
        audio_confidence=input_data.get("audio_confidence", 0.9),
    )
    
    result = inference_engine.infer(
        pet_id=pet_id,
        input_data=mm_input,
        pet_name=input_data.get("pet_name", "未命名宠物"),
        species=input_data.get("species", "dog"),
    )
    
    # 构建快照推送到前端
    snapshot = inference_engine.build_snapshot(pet_id, input_data.get("pet_name", ""))
    
    # WebSocket 广播
    ws_message = json.dumps({
        "type": "state_update",
        "pet_id": pet_id,
        "data": {
            "timestamp": snapshot.timestamp,
            "state": snapshot.state,
            "state_display": snapshot.state_display,
            "alert_level": snapshot.alert_level,
            "anxiety_score": snapshot.anxiety_score,
            "today_summary": snapshot.today_summary,
            "today_alerts": snapshot.today_alerts,
            "recent_events": snapshot.recent_events[-10:],
            "can_intervene": snapshot.can_intervene,
        }
    })
    await _broadcast(pet_id, ws_message)
    
    # 如果是告警，额外发送告警消息
    if result.alert_level in (AlertLevel.WARNING, AlertLevel.CRITICAL):
        alert_message = json.dumps({
            "type": "alert",
            "pet_id": pet_id,
            "data": {
                "level": result.alert_level.value,
                "state": result.state.value,
                "anxiety_score": result.anxiety_score,
                "reasoning": result.reasoning,
                "duration_min": round(result.state_duration_sec / 60, 1),
            }
        })
        await _broadcast(pet_id, alert_message)
    
    return JSONResponse({
        "status": "ok",
        "result": {
            "state": result.state.value,
            "alert_level": result.alert_level.value,
            "anxiety_score": result.anxiety_score,
            "reasoning": result.reasoning,
        }
    })


# ═══════════════════════════════════════════════════════════
# 语音合成 API — Xiaomi MiMo TTS v2.5
#
# 调用链: POST /api/voice/comfort
#         → MiMoVoiceClient.comfort_speech()
#         → POST token-plan-cn.xiaomimimo.com/v1/chat/completions
#         → { model: "mimo-v2-tts", messages: [{ role: "assistant", content: "..." }] }
#         → choices[0].message.audio.data (base64 WAV)
# ═══════════════════════════════════════════════════════════

voice_client: MiMoVoiceClient = None


def _get_voice() -> MiMoVoiceClient:
    global voice_client
    if voice_client is None:
        voice_client = get_voice_client()
    return voice_client


@app.post("/api/voice/comfort")
async def comfort_speech(data: dict):
    """
    生成安抚语音 — 调用小米 MiMo TTS v2.5
    
    请求体:
    {
        "pet_name": "豆包",
        "pet_id": "demo-cat-001",
        "anxiety_level": "moderate",    // mild / moderate / stress
        "custom_text": "豆包乖，爸爸马上回来"  // 可选
    }
    
    返回:
    {
        "success": true,
        "audio_base64": "UklGRiQ6Ag...",    // base64 WAV
        "audio_format": "wav",
        "text": "乖，安静下来...",
        "duration_sec": 3.5
    }
    """
    voice = _get_voice()
    result = voice.comfort_speech(
        pet_name=data.get("pet_name", "豆包"),
        anxiety_level=data.get("anxiety_level", "moderate"),
        custom_text=data.get("custom_text"),
        reference_audio=data.get("reference_audio"),
        reference_text=data.get("reference_text"),
    )
    
    if result.get("success"):
        pet_id = data.get("pet_id", "demo-cat-001")
        inference_engine.record_intervention(pet_id, "ai_voice")
    
    return JSONResponse(result)


@app.post("/api/voice/synthesize")
async def synthesize_speech(data: dict):
    """
    通用 TTS — 朗读任意文本
    
    请求体:
    {
        "text": "任意文本",
        "emotion": "gentle"    // gentle / warm / reassuring
    }
    """
    voice = _get_voice()
    result = voice.synthesize(
        text=data["text"],
        emotion=data.get("emotion", "gentle"),
    )
    return JSONResponse(result)


@app.get("/api/voice/phrases")
async def get_phrases(anxiety_level: str = "moderate"):
    """获取预设安抚短语列表"""
    voice = _get_voice()
    return JSONResponse({
        "phrases": voice.get_phrases(anxiety_level),
        "anxiety_level": anxiety_level,
    })


@app.get("/api/voice/status")
async def voice_status():
    """检查语音服务状态"""
    voice = _get_voice()
    return JSONResponse({
        "configured": voice.is_configured,
        "model": "mimo-v2-tts",
        "provider": "Xiaomi MiMo (Token Plan)",
    })


# ═══════════════════════════════════════════════════════════
# 音色训练 API
# ═══════════════════════════════════════════════════════════

trainer: VoiceTrainer = None

def _get_trainer() -> VoiceTrainer:
    global trainer
    if trainer is None:
        trainer = get_trainer()
    return trainer


@app.post("/api/voice/train")
async def start_training(data: dict):
    """
    上传录音 → 启动音色训练
    
    请求体:
    {
        "audio_base64": "...",           // 浏览器录制的 base64 音频
        "owner_id": "user-001",
        "pet_id": "demo-cat-001",
        "prompt_text": "豆包乖，爸爸在呢"   // 用户在录音中说的话
    }
    
    返回:
    {
        "success": true,
        "job_id": "train_abc123",
        "status": "training",
        "mode": "demo" | "cosyvoice" | "mimo"
    }
    """
    t = _get_trainer()
    result = t.start_training(
        audio_base64=data["audio_base64"],
        owner_id=data.get("owner_id", "default"),
        pet_id=data.get("pet_id", "demo-cat-001"),
        prompt_text=data.get("prompt_text", "豆包乖，爸爸在呢"),
    )
    return JSONResponse(result)


@app.get("/api/voice/train/status/{job_id}")
async def get_training_status(job_id: str):
    """
    轮询训练进度
    
    返回:
    {
        "success": true,
        "status": "training",     // pending / training / completed / failed
        "progress": 65.0,         // 0-100
        "voice_id": null,         // 训练完成后返回
        "has_audio": false
    }
    """
    t = _get_trainer()
    return JSONResponse(t.get_job_status(job_id))


@app.get("/api/voice/train/result/{job_id}")
async def get_training_result(job_id: str):
    """
    获取训练结果（含生成的音频）
    
    返回:
    {
        "success": true,
        "voice_id": "demo_abc123",
        "audio_base64": "...",      // 生成的安抚语音
        "audio_format": "wav"
    }
    """
    t = _get_trainer()
    return JSONResponse(t.get_job_result(job_id))


@app.get("/api/voice/train/mode")
async def get_training_mode():
    """查询当前训练模式"""
    t = _get_trainer()
    modes = {
        "cosyvoice": "CosyVoice 零样本克隆 (GPU 推理)",
        "mimo": "MiMo TTS (默认音色)",
        "demo": "Demo 模拟训练",
    }
    return JSONResponse({
        "mode": t.mode,
        "description": modes.get(t.mode, "未知"),
    })


# ═══════════════════════════════════════════════════════════
# WebSocket
# ═══════════════════════════════════════════════════════════

@app.websocket("/ws/{pet_id}")
async def websocket_pet_status(websocket: WebSocket, pet_id: str):
    """WebSocket 端点：实时推送宠物状态更新"""
    await websocket.accept()
    
    if pet_id not in ws_connections:
        ws_connections[pet_id] = []
    ws_connections[pet_id].append(websocket)
    
    print(f"🔗 WebSocket 连接: pet_id={pet_id} (当前 {len(ws_connections[pet_id])} 个连接)")
    
    try:
        # 连接后立即发送当前状态
        snapshot = inference_engine.build_snapshot(pet_id)
        await websocket.send_json({
            "type": "connected",
            "pet_id": pet_id,
            "current_state": {
                "timestamp": snapshot.timestamp,
                "state": snapshot.state,
                "state_display": snapshot.state_display,
                "alert_level": snapshot.alert_level,
                "anxiety_score": snapshot.anxiety_score,
                "today_summary": snapshot.today_summary,
                "today_alerts": snapshot.today_alerts,
                "recent_events": snapshot.recent_events[-20:],
                "can_intervene": snapshot.can_intervene,
            }
        })
        
        # 保持连接，接收客户端消息
        while True:
            data = await websocket.receive_text()
            msg = json.loads(data)
            
            # 客户端可以请求手动刷新
            if msg.get("action") == "refresh":
                snapshot = inference_engine.build_snapshot(pet_id)
                await websocket.send_json({
                    "type": "state_update",
                    "pet_id": pet_id,
                    "data": {
                        "timestamp": snapshot.timestamp,
                        "state": snapshot.state,
                        "state_display": snapshot.state_display,
                        "alert_level": snapshot.alert_level,
                        "anxiety_score": snapshot.anxiety_score,
                        "today_summary": snapshot.today_summary,
                        "today_alerts": snapshot.today_alerts,
                        "recent_events": snapshot.recent_events[-10:],
                        "can_intervene": snapshot.can_intervene,
                    }
                })
            
            elif msg.get("action") == "intervene":
                intervention_type = msg.get("type", "owner_voice")
                inference_engine.record_intervention(pet_id, intervention_type)
                await _broadcast(pet_id, json.dumps({
                    "type": "intervention_started",
                    "pet_id": pet_id,
                    "intervention_type": intervention_type,
                    "timestamp": time.time(),
                }))
    
    except WebSocketDisconnect:
        print(f"🔌 WebSocket 断开: pet_id={pet_id}")
    except Exception as e:
        print(f"⚠️ WebSocket 错误: {e}")
    finally:
        if pet_id in ws_connections:
            ws_connections[pet_id].remove(websocket)
            if not ws_connections[pet_id]:
                del ws_connections[pet_id]


@app.websocket("/ws/demo")
async def websocket_demo_control(websocket: WebSocket):
    """WebSocket 端点：Demo 模拟器控制"""
    await websocket.accept()
    demo_connections.append(websocket)
    
    print("🎬 Demo 控制面板已连接")
    
    try:
        await websocket.send_json({
            "type": "demo_status",
            "running": demo_controller.is_running,
            "scene": demo_controller.current_scene,
            "elapsed": demo_controller.elapsed_time,
        })
        
        while True:
            data = await websocket.receive_text()
            msg = json.loads(data)
            action = msg.get("action")
            
            if action == "start":
                await demo_controller.start()
                await websocket.send_json({"type": "demo_started"})
            
            elif action == "stop":
                await demo_controller.stop()
                await websocket.send_json({"type": "demo_stopped"})
            
            elif action == "reset":
                await demo_controller.reset()
                await websocket.send_json({"type": "demo_reset"})
            
            elif action == "fast_forward":
                seconds = msg.get("seconds", 30)
                await demo_controller.fast_forward(seconds)
                await websocket.send_json({"type": "demo_fast_forwarded", "seconds": seconds})
            
            elif action == "status":
                await websocket.send_json({
                    "type": "demo_status",
                    "running": demo_controller.is_running,
                    "scene": demo_controller.current_scene,
                    "elapsed": demo_controller.elapsed_time,
                })
    
    except WebSocketDisconnect:
        print("🎬 Demo 控制面板断开")
    finally:
        if websocket in demo_connections:
            demo_connections.remove(websocket)


async def _broadcast(pet_id: str, message: str):
    """向某个 pet_id 的所有 WebSocket 连接广播消息"""
    if pet_id in ws_connections:
        disconnected = []
        for ws in ws_connections[pet_id]:
            try:
                await ws.send_text(message)
            except Exception:
                disconnected.append(ws)
        for ws in disconnected:
            ws_connections[pet_id].remove(ws)


# ═══════════════════════════════════════════════════════════
# 启动入口
# ═══════════════════════════════════════════════════════════

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=8765,
        reload=True,
        log_level="info",
    )
