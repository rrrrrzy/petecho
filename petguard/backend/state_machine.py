"""
状态推理引擎 — Multi-Modal State Inference Engine

这是整个系统的核心差异化模块。

设计理念（与竞品的区别）：

  Furbo/Petcube 的做法：
    摄像头检测到"狗在叫" → Push 通知主人
  
  PetGuard 的做法：
    视觉（踱步+尾巴下垂）+ 音频（呜咽声频率↑）
    → 对比这只猫的个体基线（平时这个时段它都在睡觉）
    → 综合判定：轻度焦虑，置信度 72%
    → 持续 5min+ → 升级为中度焦虑 → Push 告警
    → 主人安抚后 → 检测行为回落 → 记录"安抚有效"

架构：
  ┌──────────┐  ┌──────────┐
  │ 视觉标签  │  │ 音频标签  │
  └────┬─────┘  └────┬─────┘
       └──────┬──────┘
              ▼
     ┌────────────────┐
     │  状态推理引擎    │  ← 这个文件
     │  (分层状态机)    │
     └───────┬────────┘
             ▼
     ┌────────────────┐
     │  结构化状态输出  │ → WebSocket → 前端
     └────────────────┘
"""

from dataclasses import dataclass, field
from typing import Dict, List, Optional, Tuple
from enum import Enum
import time
import math

from baseline import get_baseline_engine, BaselineEngine


# ═══════════════════════════════════════════════════════════
# 枚举定义
# ═══════════════════════════════════════════════════════════

class PetState(Enum):
    """宠物综合状态"""
    SLEEPING = "sleeping"               # 😴 安稳睡眠
    RESTING = "resting"                 # 😌 安静休息
    PLAYING = "playing"                 # 🎾 活跃玩耍
    EATING = "eating"                   # 🍽 进食中
    EXPLORING = "exploring"            # 🔍 探索/巡逻
    MILD_ANXIETY = "mild_anxiety"      # 🟡 轻度焦虑（短暂踱步/呜咽）
    MODERATE_ANXIETY = "moderate_anxiety"  # 🟠 中度焦虑（持续异常行为）
    STRESS = "stress"                  # 🔴 应激状态（强烈恐惧/攻击）
    SUSPECTED_DISCOMFORT = "suspected_discomfort"  # ⚠️ 疑似身体不适


class AlertLevel(Enum):
    """告警等级"""
    NONE = "none"
    INFO = "info"          # 🟢 仅记录
    WARNING = "warning"    # 🟡 静默通知
    CRITICAL = "critical"  # 🔴 强提醒+震动+声音


class BehaviorLabel(Enum):
    """视觉行为标签"""
    SLEEPING = "sleeping"
    RESTING = "resting"
    PLAYING = "playing"
    WALKING = "walking"
    PACING = "pacing"              # 踱步 → 焦虑信号
    EATING = "eating"
    DRINKING = "drinking"
    GROOMING = "grooming"          # 梳理 — 猫过度梳理=焦虑
    HIDING = "hiding"              # 躲藏 → 恐惧/不适
    SCRATCHING = "scratching"      # 抓挠家具 → 焦虑转移行为
    AGGRESSIVE = "aggressive"
    ELIMINATING = "eliminating"    # 排泄 — 室内随地排泄=应激信号
    VOMITING = "vomiting"          # 呕吐 → 健康告警
    LETHARGIC = "lethargic"        # 异常嗜睡 → 健康告警
    TREMBLING = "trembling"        # 颤抖 → 恐惧/冷/疼痛


class AudioLabel(Enum):
    """音频标签"""
    SILENT = "silent"
    PURRING = "purring"            # 猫呼噜 — 放松/自愈
    BARKING_NORMAL = "barking_normal"
    BARKING_EXCESSIVE = "barking_excessive"  # 过度吠叫
    WHINING = "whining"            # 呜咽 → 焦虑/需求
    HOWLING = "howling"            # 嚎叫 → 分离焦虑
    GROWLING = "growling"          # 低吼 → 警告/恐惧
    HISSING = "hissing"            # 嘶声 → 猫恐惧
    MEOWING_NORMAL = "meowing_normal"
    MEOWING_EXCESSIVE = "meowing_excessive"  # 过度喵叫 → 焦虑/发情
    VOMITING_SOUND = "vomiting_sound"
    COUGHING = "coughing"


# ═══════════════════════════════════════════════════════════
# 数据结构
# ═══════════════════════════════════════════════════════════

@dataclass
class MultiModalInput:
    """多模态输入"""
    timestamp: float
    behavior: str           # BehaviorLabel value
    audio: str              # AudioLabel value
    activity_level: float   # 0-1
    behavior_confidence: float  # 视觉模型置信度
    audio_confidence: float     # 音频模型置信度


@dataclass
class InferenceResult:
    """推理输出"""
    pet_id: str
    timestamp: float
    state: PetState
    alert_level: AlertLevel
    anxiety_score: float        # 0-1
    deviation_from_baseline: float  # 偏离基线的程度
    active_behavior: str
    active_audio: str
    state_duration_sec: float   # 当前状态持续了多久
    
    # 可解释信息
    reasoning: str              # 人类可读的推理过程
    deviation_factors: list = field(default_factory=list)
    
    # 安抚相关
    intervention_active: bool = False
    intervention_effect: Optional[str] = None  # "effective" / "ineffective" / "pending"


@dataclass 
class StateSnapshot:
    """完整状态快照（推送到前端）"""
    pet_id: str
    pet_name: str
    timestamp: float
    state: str                  # PetState value
    state_display: str          # 人类可读 + emoji
    alert_level: str
    anxiety_score: float
    
    # 当日统计
    today_summary: dict         # {behavior: pct, ...}
    today_alerts: int
    today_interventions: int
    
    # 安抚状态
    can_intervene: bool = False
    
    # 时间轴条目（最近 N 条）
    recent_events: list = field(default_factory=list)
    
    last_intervention: Optional[dict] = None


# ═══════════════════════════════════════════════════════════
# 核心：状态推理引擎
# ═══════════════════════════════════════════════════════════

class StateInferenceEngine:
    """
    分层状态机推理引擎
    
    第1层：瞬时判定（单帧行为+声音 → 瞬时状态）
    第2层：时序增强（N 分钟内的行为模式 → 持续状态）
    第3层：基线对比（当前行为 vs 个体基线 → 偏离度）
    第4层：告警分级（偏离度 + 持续时间 → 告警等级）
    """
    
    def __init__(self):
        self._baseline = get_baseline_engine()
        # 每个宠物的状态历史（滑动窗口）
        self._state_history: Dict[str, List[InferenceResult]] = {}
        self._max_history = 200
        
        # 每个宠物的当前持续状态
        self._current_states: Dict[str, InferenceResult] = {}
        
        # 状态持续时间追踪
        self._state_start_times: Dict[str, Dict[str, float]] = {}
        
        # 安抚追踪
        self._intervention_tracking: Dict[str, dict] = {}
    
    # ═══════════════════════════════════════════════════════
    # 第1层：瞬时判定规则
    # ═══════════════════════════════════════════════════════
    
    # 行为→状态映射规则（可解释的规则引擎，而非黑盒模型）
    BEHAVIOR_STATE_RULES = {
        "sleeping": PetState.SLEEPING,
        "resting": PetState.RESTING,
        "playing": PetState.PLAYING,
        "walking": PetState.EXPLORING,
        "eating": PetState.EATING,
        "drinking": PetState.EATING,
        "grooming": PetState.RESTING,
    }
    
    # 需要配合音频联合判断的行为
    JOINT_JUDGEMENT_BEHAVIORS = {
        "pacing", "hiding", "aggressive", "trembling", 
        "lethargic", "vomiting", "scratching", "eliminating"
    }
    
    # 焦虑相关音频
    ANXIOUS_AUDIO = {
        "whining", "howling", "growling", "hissing",
        "barking_excessive", "meowing_excessive"
    }
    
    # 健康告警音频
    HEALTH_ALERT_AUDIO = {"vomiting_sound", "coughing"}
    
    def _instant_inference(self, input_data: MultiModalInput) -> Tuple[PetState, str]:
        """
        第1层：单帧行为+声音 → 瞬时状态
        
        返回 (PetState, reasoning_text)
        """
        behavior = input_data.behavior
        audio = input_data.audio
        
        # 规则1：直接行为映射
        if behavior in self.BEHAVIOR_STATE_RULES:
            state = self.BEHAVIOR_STATE_RULES[behavior]
            return state, f"行为「{behavior}」直接映射为 {state.value}"
        
        # 规则2：过度梳理 → 猫的焦虑行为
        if behavior == "grooming" and input_data.activity_level > 0.7:
            return PetState.MILD_ANXIETY, "过度梳理行为，可能为焦虑转移"
        
        # 规则3：踱步 + 焦虑叫声 → 焦虑升级
        if behavior == "pacing":
            if audio in self.ANXIOUS_AUDIO:
                return PetState.MODERATE_ANXIETY, f"踱步+焦虑叫声「{audio}」→ 中度焦虑"
            return PetState.MILD_ANXIETY, "持续踱步 → 轻度焦虑"
        
        # 规则4：躲藏
        if behavior == "hiding":
            if audio in self.ANXIOUS_AUDIO:
                return PetState.STRESS, f"躲藏+恐惧叫声「{audio}」→ 应激"
            return PetState.MODERATE_ANXIETY, "躲藏行为 → 中度焦虑/恐惧"
        
        # 规则5：攻击行为
        if behavior == "aggressive":
            return PetState.STRESS, "攻击行为 → 应激状态"
        
        # 规则6：颤抖
        if behavior == "trembling":
            return PetState.STRESS, "颤抖 → 强烈恐惧或疼痛"
        
        # 规则7：呕吐 + 呕吐声
        if behavior == "vomiting" or audio == "vomiting_sound":
            return PetState.SUSPECTED_DISCOMFORT, "检测到呕吐 → 疑似身体不适"
        
        # 规则8：异常嗜睡
        if behavior == "lethargic":
            return PetState.SUSPECTED_DISCOMFORT, "异常嗜睡 → 疑似身体不适"
        
        # 规则9：室内排泄 → 强烈应激信号（猫尤其）
        if behavior == "eliminating":
            return PetState.STRESS, "室内随机排泄 → 强烈应激或健康问题"
        
        # 规则10：抓挠家具
        if behavior == "scratching" and audio != "purring":
            return PetState.MILD_ANXIETY, "异常抓挠 → 焦虑转移行为"
        
        # 默认
        return PetState.RESTING, f"行为「{behavior}」未匹配特定规则，默认休息"
    
    # ═══════════════════════════════════════════════════════
    # 第2层：时序增强
    # ═══════════════════════════════════════════════════════
    
    def _temporal_smoothing(
        self, pet_id: str, instant_state: PetState, timestamp: float
    ) -> PetState:
        """
        第2层：根据最近 N 分钟的状态历史，平滑瞬时判断
        
        作用：
        - 避免单帧误判（摄像头误检一帧踱步 → 不立即报焦虑）
        - 确认持续性（连续 5 分钟踱步 → 确认焦虑）
        """
        history = self._state_history.get(pet_id, [])
        if not history:
            return instant_state
        
        # 获取最近 5 分钟内的历史状态
        recent_window = [
            h for h in history 
            if timestamp - h.timestamp < 300  # 5 分钟
        ]
        
        if len(recent_window) < 3:
            return instant_state
        
        # 如果最近 5 分钟内大部分状态一致，保持那个状态
        from collections import Counter
        state_counts = Counter(h.state for h in recent_window)
        dominant_state, count = state_counts.most_common(1)[0]
        
        # 如果主导状态占 60% 以上，且不是当前瞬时状态
        if count / len(recent_window) >= 0.6:
            # 焦虑升级逻辑：短暂踱步 → 持续踱步 → 升级
            if (instant_state == PetState.MILD_ANXIETY and 
                dominant_state == PetState.MILD_ANXIETY and
                count >= 10):  # 持续 10+ 次采样
                # 检查是否应该升级到中度
                return PetState.MODERATE_ANXIETY
            
            # 下降逻辑：如果瞬时状态回落到正常，但历史仍是焦虑
            # 使用平滑过渡：保持主导状态但要加衰减
            if instant_state in (PetState.SLEEPING, PetState.RESTING, PetState.PLAYING):
                if dominant_state in (PetState.MILD_ANXIETY, PetState.MODERATE_ANXIETY):
                    return dominant_state  # 还不降级，观察中
        
        return instant_state
    
    # ═══════════════════════════════════════════════════════
    # 第4层：告警分级
    # ═══════════════════════════════════════════════════════
    
    def _determine_alert_level(
        self, state: PetState, anxiety_score: float, 
        state_duration_sec: float, deviation_from_baseline: float
    ) -> AlertLevel:
        """根据状态 + 持续时长 + 偏离度 → 告警等级"""
        
        # 健康告警：最高优先级
        if state == PetState.SUSPECTED_DISCOMFORT:
            return AlertLevel.CRITICAL
        
        # 应激：立即强提醒
        if state == PetState.STRESS:
            return AlertLevel.CRITICAL
        
        # 中度焦虑
        if state == PetState.MODERATE_ANXIETY:
            if state_duration_sec > 600:  # 持续 10 分钟+
                return AlertLevel.CRITICAL
            if state_duration_sec > 300:  # 5-10 分钟
                return AlertLevel.WARNING
            return AlertLevel.WARNING
        
        # 轻度焦虑
        if state == PetState.MILD_ANXIETY:
            if state_duration_sec > 600:  # 持续 10 分钟+
                return AlertLevel.WARNING
            return AlertLevel.INFO
        
        # 正常状态
        return AlertLevel.NONE
    
    # ═══════════════════════════════════════════════════════
    # 主推理入口
    # ═══════════════════════════════════════════════════════
    
    def infer(
        self, pet_id: str, input_data: MultiModalInput,
        pet_name: str = "", species: str = "dog"
    ) -> InferenceResult:
        """
        完整的四层推理管线
        
        输入：视觉标签 + 音频标签 + 时间戳
        输出：综合状态 + 告警等级 + 推理过程
        """
        timestamp = input_data.timestamp
        
        # === 第1层：瞬时判定 ===
        instant_state, reasoning = self._instant_inference(input_data)
        
        # === 第2层：时序平滑 ===
        smoothed_state = self._temporal_smoothing(pet_id, instant_state, timestamp)
        
        # === 第3层：基线对比 ===
        hour_of_day = int((timestamp % 86400) / 3600)
        deviation = self._baseline.detect_deviation(
            pet_id=pet_id,
            current_behavior=input_data.behavior,
            current_audio=input_data.audio,
            activity_level=input_data.activity_level,
            hour_of_day=hour_of_day
        )
        
        anxiety_score = deviation["anxiety_score"]
        deviation_from_baseline = anxiety_score
        
        # 如果基线检测到偏离但规则引擎没抓到，用基线结果覆盖
        if deviation["deviated"] and smoothed_state in (
            PetState.RESTING, PetState.EXPLORING, PetState.PLAYING
        ):
            if anxiety_score > 0.6:
                smoothed_state = PetState.MODERATE_ANXIETY
                reasoning += f"；基线探测到显著偏离（{anxiety_score:.2f}），覆盖为中度焦虑"
            elif anxiety_score > 0.3:
                smoothed_state = PetState.MILD_ANXIETY
                reasoning += f"；基线偏离（{anxiety_score:.2f}），覆盖为轻度焦虑"
        
        # === 第4层：告警分级 ===
        state_duration = self._track_state_duration(pet_id, smoothed_state, timestamp)
        alert_level = self._determine_alert_level(
            smoothed_state, anxiety_score, state_duration, deviation_from_baseline
        )
        
        # === 检查安抚状态 ===
        intervention = self._intervention_tracking.get(pet_id, {})
        
        result = InferenceResult(
            pet_id=pet_id,
            timestamp=timestamp,
            state=smoothed_state,
            alert_level=alert_level,
            anxiety_score=anxiety_score,
            deviation_from_baseline=deviation_from_baseline,
            active_behavior=input_data.behavior,
            active_audio=input_data.audio,
            state_duration_sec=state_duration,
            reasoning=reasoning,
            deviation_factors=deviation.get("deviation_factors", []),
            intervention_active=intervention.get("active", False),
            intervention_effect=intervention.get("effect"),
        )
        
        # 存入历史
        if pet_id not in self._state_history:
            self._state_history[pet_id] = []
        self._state_history[pet_id].append(result)
        if len(self._state_history[pet_id]) > self._max_history:
            self._state_history[pet_id] = self._state_history[pet_id][-self._max_history:]
        
        self._current_states[pet_id] = result
        
        return result
    
    # ═══════════════════════════════════════════════════════
    # 辅助方法
    # ═══════════════════════════════════════════════════════
    
    def _track_state_duration(
        self, pet_id: str, state: PetState, timestamp: float
    ) -> float:
        """追踪当前状态持续了多久"""
        if pet_id not in self._state_start_times:
            self._state_start_times[pet_id] = {}
        
        state_key = state.value
        prev_state = self._current_states.get(pet_id)
        
        if prev_state and prev_state.state == state:
            # 同一状态持续
            if state_key not in self._state_start_times[pet_id]:
                self._state_start_times[pet_id][state_key] = prev_state.timestamp
            return timestamp - self._state_start_times[pet_id][state_key]
        else:
            # 状态切换
            self._state_start_times[pet_id] = {state_key: timestamp}
            return 0.0
    
    def get_current_state(self, pet_id: str) -> Optional[InferenceResult]:
        """获取当前状态"""
        return self._current_states.get(pet_id)
    
    def get_recent_events(self, pet_id: str, n: int = 20) -> list:
        """获取最近 N 条事件"""
        history = self._state_history.get(pet_id, [])
        return history[-n:]
    
    def record_intervention(self, pet_id: str, intervention_type: str) -> dict:
        """记录一次安抚干预"""
        self._intervention_tracking[pet_id] = {
            "active": True,
            "type": intervention_type,  # "owner_voice" / "ai_voice"
            "start_time": time.time(),
            "effect": "pending"
        }
        return self._intervention_tracking[pet_id]
    
    def check_intervention_effect(self, pet_id: str) -> Optional[str]:
        """
        检查安抚效果
        
        逻辑：安抚后如果焦虑评分降下来了 → effective
              安抚后焦虑评分没变化 → ineffective
        """
        intervention = self._intervention_tracking.get(pet_id, {})
        if not intervention.get("active"):
            return None
        
        current = self._current_states.get(pet_id)
        if not current:
            return None
        
        elapsed = time.time() - intervention["start_time"]
        if elapsed < 30:  # 30 秒内不做判断
            return "pending"
        
        # 如果状态回归正常
        if current.state in (PetState.SLEEPING, PetState.RESTING, PetState.PLAYING):
            intervention["effect"] = "effective"
            intervention["active"] = False
            return "effective"
        
        # 如果焦虑下降
        if current.anxiety_score < 0.3:
            intervention["effect"] = "effective"
            intervention["active"] = False
            return "effective"
        
        if elapsed > 120:  # 2 分钟后还没好转
            intervention["effect"] = "ineffective"
            intervention["active"] = False
            return "ineffective"
        
        return "pending"
    
    # ═══════════════════════════════════════════════════════
    # 构建前端快照
    # ═══════════════════════════════════════════════════════
    
    STATE_DISPLAY = {
        "sleeping": "😴 安稳睡觉",
        "resting": "😌 安静休息",
        "playing": "🎾 活跃玩耍", 
        "eating": "🍽 进食中",
        "exploring": "🔍 自由探索",
        "mild_anxiety": "🟡 轻度焦虑",
        "moderate_anxiety": "🟠 中度焦虑",
        "stress": "🔴 应激状态",
        "suspected_discomfort": "⚠️ 疑似身体不适",
    }
    
    def build_snapshot(
        self, pet_id: str, pet_name: str = "未命名宠物"
    ) -> StateSnapshot:
        """构建推送到前端的完整状态快照"""
        current = self._current_states.get(pet_id)
        if not current:
            return StateSnapshot(
                pet_id=pet_id, pet_name=pet_name,
                timestamp=time.time(),
                state="unknown", state_display="❓ 等待数据",
                alert_level="none", anxiety_score=0.0,
                today_summary={}, today_alerts=0, today_interventions=0,
                recent_events=[], can_intervene=False
            )
        
        # 当日统计
        history = self._state_history.get(pet_id, [])
        today_start = time.time() - 86400
        today_events = [h for h in history if h.timestamp > today_start]
        
        # 行为分布
        behavior_counts = {}
        for h in today_events:
            b = h.active_behavior
            behavior_counts[b] = behavior_counts.get(b, 0) + 1
        total = max(1, sum(behavior_counts.values()))
        today_summary = {b: round(c / total * 100, 1) for b, c in behavior_counts.items()}
        
        # 告警和干预计数
        today_alerts = sum(1 for h in today_events if h.alert_level != AlertLevel.NONE)
        today_interventions = sum(
            1 for h in today_events if h.intervention_active
        )
        
        # 最近事件
        recent_events = [
            {
                "time": h.timestamp,
                "state": h.state.value,
                "display": self.STATE_DISPLAY.get(h.state.value, h.state.value),
                "behavior": h.active_behavior,
                "audio": h.active_audio,
                "anxiety_score": h.anxiety_score,
                "alert": h.alert_level.value if h.alert_level != AlertLevel.NONE else None,
                "intervention": h.intervention_effect,
            }
            for h in history[-20:]
        ]
        
        # 安抚状态
        intervention = self._intervention_tracking.get(pet_id, {})
        can_intervene = current.state in (
            PetState.MILD_ANXIETY, PetState.MODERATE_ANXIETY, PetState.STRESS
        )
        last_intervention = None
        if intervention:
            last_intervention = {
                "type": intervention.get("type"),
                "start_time": intervention.get("start_time"),
                "effect": intervention.get("effect"),
            }
        
        return StateSnapshot(
            pet_id=pet_id,
            pet_name=pet_name,
            timestamp=current.timestamp,
            state=current.state.value,
            state_display=self.STATE_DISPLAY.get(current.state.value, current.state.value),
            alert_level=current.alert_level.value,
            anxiety_score=current.anxiety_score,
            today_summary=today_summary,
            today_alerts=today_alerts,
            today_interventions=today_interventions,
            recent_events=recent_events,
            can_intervene=can_intervene,
            last_intervention=last_intervention,
        )


# ── 全局单例 ─────────────────────────────────
_engine: Optional[StateInferenceEngine] = None

def get_inference_engine() -> StateInferenceEngine:
    global _engine
    if _engine is None:
        _engine = StateInferenceEngine()
    return _engine
