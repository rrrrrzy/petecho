# 🐾 PetGuard — AI 宠物情绪守护系统

> **面向宠物店和办公族的宠物情绪与应激守护平台**  
> 多模态感知 → 状态推理 → 异常告警 → 远程安抚 → 照护报告  
> Hackathon MVP v0.1.0

---

## 🎯 一句话

**把宠物 8 小时的沉默，翻译成主人能听懂的语言。**

---

## 🏗️ 架构

```
┌─────────────────────────────────────────────┐
│               摄像头端（边缘推理）              │
│   视觉 → YOLO 姿态估计 → 行为标签              │
│   音频 → YAMNet 特征提取 → 声音标签            │
│                  ↓                          │
│         边缘状态机（轻量推理）                  │
└────────────────────┬────────────────────────┘
                     ↓
┌─────────────────────────────────────────────┐
│                云端推理引擎                   │
│   ┌───────────────────────────────────┐     │
│   │  第1层：瞬时判定（规则引擎）         │     │
│   │  第2层：时序平滑（5min滑动窗口）    │     │
│   │  第3层：基线对比（个体偏离度）       │     │
│   │  第4层：告警分级（INFO/WARN/CRIT）  │     │
│   └───────────────────────────────────┘     │
│                  ↓                          │
│         结构化状态输出 + WebSocket 推送        │
└────────────────────┬────────────────────────┘
                     ↓
┌─────────────────────────────────────────────┐
│                 用户端                       │
│   📱 主人 Dashboard（实时状态 + 告警 + 安抚）  │
│   🏪 宠物店后台（照护日报 + 信任度展示）        │
└─────────────────────────────────────────────┘
```

---

## 🚀 快速启动

### 环境要求

- Python 3.10+
- Node.js 18+
- npm 9+

### 一键启动

```bash
# Linux/macOS
bash start.sh

# Windows
start.bat
```

### 手动启动

```bash
# 1. 后端
cd backend
pip install -r requirements.txt
python main.py
# → http://localhost:8765
# → API 文档: http://localhost:8765/docs

# 2. 前端（新终端）
cd frontend
npm install
npm run dev
# → http://localhost:3000
```

### 启动 Demo 剧本

```bash
# 方法1：通过 WebSocket 控制（推荐）
# 连接到 ws://localhost:8765/ws/demo
# 发送: {"action":"start"}

# 方法2：Python 脚本
cd backend
python3 -c "
import asyncio
from demo_controller import DemoController
from state_machine import get_inference_engine

async def main():
    engine = get_inference_engine()
    demo = DemoController(engine)
    await demo.start()
    await asyncio.sleep(300)  # 运行 5 分钟

asyncio.run(main())
"
```

---

## 📂 项目结构

```
petguard/
├── backend/
│   ├── main.py              # FastAPI 入口 + WebSocket + REST API
│   ├── state_machine.py     # 🔥 核心：四层状态推理引擎
│   ├── baseline.py          # 个体基线引擎（偏离度计算）
│   ├── demo_controller.py   # Demo 模拟器（5 分钟剧本）
│   └── requirements.txt
├── frontend/
│   ├── app/
│   │   ├── page.tsx              # 主人 Dashboard
│   │   ├── pet-shop/page.tsx     # 宠物店后台
│   │   ├── layout.tsx            # 全局布局
│   │   └── globals.css           # 样式
│   ├── components/
│   │   ├── PetStatusCard.tsx     # 宠物状态大卡片
│   │   ├── Timeline.tsx          # 行为时间轴
│   │   ├── AlertBanner.tsx       # 告警横幅（分级）
│   │   ├── VoicePanel.tsx        # 语音安抚面板
│   │   └── DailyReport.tsx       # 照护日报组件
│   └── lib/
│       └── websocket.ts          # WebSocket 客户端
├── start.sh / start.bat          # 一键启动脚本
└── README.md
```

---

## 🎬 Demo 剧本（5 分钟）

| 时间   | 状态 | 画面 |
|--------|------|------|
| 0:00-1:00 | 😴 安稳睡觉 | 豆包在窗台睡觉，呼吸平稳 |
| 1:00-1:30 | 😌 正常活动 | 醒来散步喝水 |
| 1:30-2:30 | 🟡→🟠 焦虑升级 | 踱步 + 呜咽 → 持续性焦虑 |
| 2:30 | 🔴 告警推送 | 手机强提醒：检测到中度焦虑 |
| 2:30-3:00 | 📢 主人安抚 | 摄像头播放主人语音 |
| 3:00-4:00 | ✅ 回归平静 | 踱步停止，逐渐安静 |
| 4:00-5:00 | 📊 生成日报 | 照护报告 + 异常处理记录 |

---

## 🔑 核心差异化

| 维度 | Furbo/Petcube | PetGuard |
|------|--------------|----------|
| 识别能力 | 动作检测 | **多模态状态推理** |
| 告警逻辑 | 通用规则 | **个体基线偏离检测** |
| 干预方式 | 主人说话 | **主人语音 + AI 拟声 + 效果反馈闭环** |
| 数据沉淀 | 视频片段 | **结构化行为档案 + 照护日报** |
| 商业模式 | C 端硬件 | **B2B2C：宠物店→客户** |
| 多宠物 | ❌ | **互动关系图谱 + 独立基线** |

---

## 🧠 科学依据

本系统的状态推理规则参考了以下动物行为学研究成果：

- **分离焦虑行为特征**：踱步（pacing）、过度发声（excessive vocalization）、破坏行为、室内排泄是犬猫分离焦虑的四大核心行为指标
- **主人声音的安抚效应**：多项研究表明，播放主人声音可以显著降低犬类心率和皮质醇水平，效果优于陌生声音
- **个体基线概念**：同一品种不同个体的活动量和叫声频率差异可达 40-60%，因此"偏离自身常态"比"绝对阈值"更可靠
- **猫的焦虑转移行为**：过度梳理（excessive grooming）和抓挠家具被称为"转移行为"，是猫焦虑的典型表现

---

## ⚠️ 免责声明

- 本系统为辅助工具，不构成兽医诊断
- 语音克隆功能需要用户主动授权和声纹录制
- 所有数据在本地完成推理，仅上传结构化标签
- 宠物店分享报告需获得客户授权

---

## 📄 License

MIT — Hackathon Demo
