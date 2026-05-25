"""
个体基线模块 — Individual Pet Baseline Engine

核心概念：
每只宠物都有独特的行为模式。系统不是用通用规则判断"踱步=焦虑"，
而是先学习这只宠物的正常行为基线，偏离基线才触发告警。

科学依据：
- 犬类行为学研究表明，同一品种的不同个体活动量和叫声频率差异可达 40-60%
- 宠物应激反应的核心指标是"偏离个体常态"，而非绝对行为值
- 7 天观察期足以建立初步个体基线 (Overall, 2013; Blackwell et al., 2013)

基线维度：
1. 行为分布 — 各行为标签的时间占比
2. 声音分布 — 各声音标签的频率分布
3. 活动节律 — 24h 活动曲线
4. 睡眠模式 — 典型睡眠时段和时长
"""

from dataclasses import dataclass, field
from typing import Dict, List, Optional
from collections import defaultdict
import time
import math


@dataclass
class BehaviorSample:
    """单次行为采样"""
    timestamp: float
    behavior: str          # sleeping, resting, playing, walking, pacing, eating, grooming, hiding, aggressive
    audio: str             # silent, purring, barking_normal, whining, howling, growling, hissing, vomiting
    duration_sec: float
    activity_level: float  # 0.0 - 1.0，从姿态估计推算的活动强度


@dataclass
class BaselineProfile:
    """个体基线档案"""
    pet_id: str
    pet_name: str
    species: str           # dog / cat
    breed: str
    
    # 行为分布：behavior -> 占比 (0-1)
    behavior_distribution: Dict[str, float] = field(default_factory=dict)
    
    # 声音分布：audio -> 频率 (次/小时)
    audio_frequency: Dict[str, float] = field(default_factory=dict)
    
    # 小时级活动曲线：hour(0-23) -> 平均活动强度
    hourly_activity: Dict[int, float] = field(default_factory=dict)
    
    # 睡眠模式
    avg_sleep_duration_hours: float = 0.0
    typical_sleep_start_hour: int = 22
    typical_sleep_end_hour: int = 6
    
    # 统计
    total_samples: int = 0
    days_tracked: int = 0
    last_updated: float = 0.0
    
    # 异常阈值（基于自身方差的倍数）
    deviation_threshold: float = 2.0  # 偏离均值 N 个标准差视为异常
    
    # 敏感度设置（用户可调）
    sensitivity: str = "medium"  # low / medium / high
    
    def is_ready(self) -> bool:
        """基线是否足够成熟（至少需要 3 天数据）"""
        return self.days_tracked >= 3


class BaselineEngine:
    """
    个体基线引擎
    
    三个核心功能：
    1. 持续学习 — 接收行为采样，更新基线
    2. 偏离检测 — 判断当前行为是否偏离个体常态
    3. 趋势分析 — 长期行为变化趋势
    """
    
    def __init__(self):
        self._profiles: Dict[str, BaselineProfile] = {}
        self._sample_buffers: Dict[str, List[BehaviorSample]] = defaultdict(list)
        self._max_buffer_size = 10000  # 保留最近 10000 条采样
    
    # ── 创建/获取 ─────────────────────────────
    
    def get_or_create_profile(
        self, pet_id: str, pet_name: str = "", species: str = "dog", breed: str = ""
    ) -> BaselineProfile:
        if pet_id not in self._profiles:
            self._profiles[pet_id] = BaselineProfile(
                pet_id=pet_id, pet_name=pet_name, species=species, breed=breed
            )
        return self._profiles[pet_id]
    
    # ── 数据采集 ─────────────────────────────
    
    def ingest(self, pet_id: str, sample: BehaviorSample) -> None:
        """摄入一条行为采样，更新缓冲区"""
        self.ingest_sample(pet_id, sample)
    
    def ingest_sample(self, pet_id: str, sample: BehaviorSample) -> None:
        """摄入一条带 pet_id 的行为采样"""
        profile = self.get_or_create_profile(pet_id)
        buffer = self._sample_buffers.get(pet_id, [])
        buffer.append(sample)
        if len(buffer) > self._max_buffer_size:
            buffer = buffer[-self._max_buffer_size:]
        self._sample_buffers[pet_id] = buffer
        profile.total_samples += 1
    
    # ── 基线更新 ─────────────────────────────
    
    def update_baseline(self, pet_id: str) -> BaselineProfile:
        """根据采集到的数据重新计算基线"""
        profile = self.get_or_create_profile(pet_id)
        samples = self._sample_buffers.get(pet_id, [])
        
        if len(samples) < 100:
            return profile  # 样本不足
        
        # 1. 行为分布
        behavior_counts = defaultdict(float)
        total_duration = 0.0
        for s in samples:
            behavior_counts[s.behavior] += s.duration_sec
            total_duration += s.duration_sec
        
        if total_duration > 0:
            profile.behavior_distribution = {
                b: c / total_duration for b, c in behavior_counts.items()
            }
        
        # 2. 声音分布（每小时频率）
        timespan_hours = (samples[-1].timestamp - samples[0].timestamp) / 3600
        if timespan_hours > 0:
            audio_counts = defaultdict(int)
            for s in samples:
                if s.audio != "silent":
                    audio_counts[s.audio] += 1
            profile.audio_frequency = {
                a: c / timespan_hours for a, c in audio_counts.items()
            }
        
        # 3. 小时级活动曲线
        hourly_activity = defaultdict(list)
        for s in samples:
            # 用时间戳推算小时 (UTC)
            hour = int((s.timestamp % 86400) / 3600)
            hourly_activity[hour].append(s.activity_level)
        
        profile.hourly_activity = {
            h: sum(vals) / len(vals) for h, vals in hourly_activity.items()
        }
        
        # 4. 睡眠模式
        sleep_samples = [s for s in samples if s.behavior == "sleeping"]
        if sleep_samples:
            profile.avg_sleep_duration_hours = sum(
                s.duration_sec for s in sleep_samples
            ) / 3600 / max(1, profile.days_tracked)
        
        profile.last_updated = time.time()
        return profile
    
    # ── 偏离检测 — 核心算法 ──────────────────
    
    def detect_deviation(
        self, pet_id: str, current_behavior: str, current_audio: str, 
        activity_level: float, hour_of_day: int
    ) -> dict:
        """
        检测当前行为是否偏离个体基线。
        
        返回：
        {
            "deviated": bool,
            "anxiety_score": float,       # 0-1，综合焦虑评分
            "deviation_factors": [...],   # 具体哪些维度偏离了
            "confidence": float,          # 判断置信度
        }
        """
        profile = self.get_or_create_profile(pet_id)
        
        if not profile.is_ready():
            return {
                "deviated": False,
                "anxiety_score": 0.0,
                "deviation_factors": [],
                "confidence": 0.3,
                "note": "基线数据不足，使用通用规则"
            }
        
        factors = []
        anxiety_score = 0.0
        weight_sum = 0.0
        
        # 因子1：活动强度偏离小时基线
        baseline_activity = profile.hourly_activity.get(hour_of_day)
        if baseline_activity is not None and baseline_activity > 0.05:
            ratio = activity_level / baseline_activity
            if ratio > 2.0:  # 当前活动强度是平时同期的 2 倍+
                severity = min(1.0, (ratio - 1.0) / 3.0)
                factors.append({
                    "factor": "activity_spike",
                    "detail": f"活动强度 {activity_level:.2f}，基线 {baseline_activity:.2f}（{ratio:.1f}x）",
                    "severity": severity
                })
                anxiety_score += severity * 0.3
                weight_sum += 0.3
        
        # 因子2：异常行为占比
        anxious_behaviors = ["pacing", "hiding", "aggressive", "excessive_grooming"]
        if current_behavior in anxious_behaviors:
            baseline_pct = profile.behavior_distribution.get(current_behavior, 0)
            if baseline_pct < 0.05:  # 平时几乎不出现
                severity = 0.7
                factors.append({
                    "factor": "rare_anxious_behavior",
                    "detail": f"罕见行为「{current_behavior}」出现，平时占比仅 {baseline_pct:.1%}",
                    "severity": severity
                })
                anxiety_score += severity * 0.4
                weight_sum += 0.4
        
        # 因子3：异常叫声
        anxious_audio = ["whining", "howling", "growling", "hissing"]
        if current_audio in anxious_audio:
            baseline_freq = profile.audio_frequency.get(current_audio, 0)
            if baseline_freq < 0.1:  # 平时每小时不到 0.1 次
                severity = 0.8
                factors.append({
                    "factor": "rare_vocalization",
                    "detail": f"异常叫声「{current_audio}」出现，平时频率 {baseline_freq:.1f}/h",
                    "severity": severity
                })
                anxiety_score += severity * 0.3
                weight_sum += 0.3
        
        # 综合评分（加权）
        if weight_sum > 0:
            anxiety_score = anxiety_score / weight_sum
        anxiety_score = min(1.0, anxiety_score)
        
        deviated = anxiety_score > 0.3
        
        return {
            "deviated": deviated,
            "anxiety_score": round(anxiety_score, 2),
            "deviation_factors": factors,
            "confidence": 0.7 if profile.days_tracked >= 7 else 0.5,
        }
    
    # ── 趋势分析 ─────────────────────────────
    
    def get_trend(self, pet_id: str, metric: str = "activity", days: int = 7) -> dict:
        """获取指定指标的趋势"""
        samples = self._sample_buffers.get(pet_id, [])
        if not samples:
            return {"trend": "insufficient_data", "change_pct": 0.0}
        
        # 简单实现：比较最近一天和之前几天的均值
        now = time.time()
        recent = [s for s in samples if s.timestamp > now - 86400]
        earlier = [s for s in samples if now - 86400 * days < s.timestamp <= now - 86400]
        
        if not recent or not earlier:
            return {"trend": "stable", "change_pct": 0.0}
        
        if metric == "activity":
            recent_avg = sum(s.activity_level for s in recent) / len(recent)
            earlier_avg = sum(s.activity_level for s in earlier) / len(earlier)
            if earlier_avg > 0:
                change = (recent_avg - earlier_avg) / earlier_avg
                trend = "increasing" if change > 0.15 else "decreasing" if change < -0.15 else "stable"
                return {"trend": trend, "change_pct": round(change * 100, 1)}
        
        return {"trend": "stable", "change_pct": 0.0}


# ── 全局单例 ─────────────────────────────────
_engine: Optional[BaselineEngine] = None


def get_baseline_engine() -> BaselineEngine:
    global _engine
    if _engine is None:
        _engine = BaselineEngine()
    return _engine
