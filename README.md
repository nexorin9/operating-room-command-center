# 手术室战情室 - Operating Room Command Center

手术室实时状态战情室看板 — 解析手麻系统日志时间戳，实时渲染手术室泳道图，供麻醉科主任和医务科全局监控手术进度，支持CLI查询和Web大屏两种模式。

## 功能特性

- **实时监控**：WebSocket 实时推送手术状态变更
- **泳道图可视化**：基于 ECharts 的甘特图展示各手术室进度
- **CLI 工具**：支持 status、history、summary、watch 等命令
- **多格式支持**：支持 JSON 和 CSV 格式的手麻日志解析
- **模拟器**：内置日志模拟器，方便测试和演示

## 技术架构

- **后端**：Node.js + TypeScript + Express + Socket.io
- **前端**：原生 HTML/CSS/JS + ECharts
- **数据流**：手麻日志 → 解析器 → 内存仓库 → Socket.io 推送 → Web 前端

## 目录结构

```
operating-room-command-center/
├── src/
│   ├── cli/          # 命令行工具
│   │   └── commands/ # status/history/summary/watch 命令
│   ├── engine/       # 状态机与数据模型
│   ├── parser/       # 日志解析器（JSON/CSV）
│   ├── api/          # REST API + Socket.io
│   │   └── routes/   # rooms/sessions/logs 路由
│   ├── simulator/    # 测试数据模拟器
│   └── web/          # Web 前端
├── data/             # 数据目录
├── logs/             # 日志目录
├── docs/             # 文档与截图
├── README.md
└── package.json
```

## 安装

```bash
npm install
```

## 构建

```bash
npm run build
```

## CLI 命令行工具

### 全局选项

| 选项 | 说明 |
|------|------|
| `--help`, `-h` | 显示帮助信息 |
| `--version`, `-v` | 显示版本号 |
| `--json` | 以 JSON 格式输出结果 |

### status - 查看手术室状态

查看所有手术室当前状态，以表格形式展示。

```bash
# 查看所有手术室状态
npm run cli -- status

# 以 JSON 格式输出
npm run cli -- status --json

# 仅显示指定手术室
npm run cli -- status --room OR-001

# 显示详细信息
npm run cli -- status --verbose
```

**输出格式**：

| 序号 | 手术室 | 房间状态 | 患者 | 手术名称 | 手术状态 | 进行时长 |
|------|--------|----------|------|----------|----------|----------|
| 1 | OR-001 | 使用中 | 张三 | 腹腔镜胆囊切除术 | 手术中 | 1h 23m |

**状态颜色**：
- 绿色：手术进行中（SURGERY_IN_PROGRESS, ANESTHESIA_INDUCING）
- 黄色：等待状态（SCHEDULED, PATIENT_IN, ANESTHESIA_RECOVERING）
- 灰色：结束状态（SURGERY_ENDED, PATIENT_OUT）

### history - 查询历史手术

查询历史手术记录，支持多种过滤条件。

```bash
# 查看所有历史记录（默认最近50条）
npm run cli -- history

# 按日期范围查询
npm run cli -- history --from 2024-01-01 --to 2024-01-31

# 按手术室过滤
npm run cli -- history --room OR-001

# 按状态过滤
npm run cli -- history --status SURGERY_ENDED

# 限制返回条数
npm run cli -- history --limit 20

# 组合使用
npm run cli -- history --from 2024-01-01 --to 2024-01-31 --room OR-001 --limit 10

# JSON 格式输出
npm run cli -- history --json
```

**支持的 `--status` 值**：

| 枚举值 | 中文说明 |
|--------|----------|
| SCHEDULED | 已排程 |
| PATIENT_IN | 患者入室 |
| ANESTHESIA_INDUCING | 麻醉诱导中 |
| SURGERY_IN_PROGRESS | 手术进行中 |
| SURGERY_ENDED | 手术结束 |
| ANESTHESIA_RECOVERING | 麻醉复苏中 |
| PATIENT_OUT | 患者离室 |

### summary - 统计摘要

输出手术统计摘要，包括各状态数量、手术室利用率等。

```bash
# 默认显示全部统计
npm run cli -- summary

# 今日统计
npm run cli -- summary --today

# 昨日统计
npm run cli -- summary --yesterday

# 本月统计
npm run cli -- summary --month

# JSON 格式输出
npm run cli -- summary --json

# CSV 格式导出
npm run cli -- summary --export csv
```

**输出内容**：
- 顶部汇总卡片：总手术数、进行中、等待、已完成
- 各状态明细（带 ASCII 进度条）
- 关键指标：急诊数、计划手术数、已完成数、超时数、平均时长
- 手术室利用率表格（带利用率进度条）

### watch - 实时监控

实时监控手术室状态，每隔指定秒数自动刷新。

```bash
# 默认每5秒刷新
npm run cli -- watch

# 每10秒刷新
npm run cli -- watch --interval 10

# 仅监控指定手术室
npm run cli -- watch --room OR-001

# 退出方式：按 `q` 键或 `Ctrl+C`
```

## Web 大屏模式

启动 Web 战情室大屏，支持实时泳道图展示。

```bash
# 启动 API 服务器（默认端口 3000）
npm start

# 自定义端口
PORT=8080 npm start
```

启动后访问：
- Web 大屏：`http://localhost:3000`
- API 根路径：`http://localhost:3000/api`

### Web 大屏功能

- **泳道图**：ECharts 甘特图展示各手术室手术进度
- **实时更新**：Socket.io 实时接收状态变更
- **详情弹窗**：点击手术条显示详细信息
- **全屏模式**：按 `F11` 或点击按钮进入全屏
- **视图切换**：支持全局泳道图和单手术室详情视图切换

### Web 大屏命令行参数

| 参数 | 说明 | 默认值 |
|------|------|--------|
| `--server-url` | Socket.io 服务器地址 | `http://localhost:3000` |
| `--api-url` | REST API 服务器地址 | `http://localhost:3000` |
| `--refresh-interval` | 自动刷新间隔（毫秒） | 30000 |
| `--no-fullscreen-hint` | 禁用全屏提示 | false |

**URL 参数示例**：
```
http://localhost:3000/?server-url=http://localhost:3000&refresh-interval=60000
```

## 模拟器

内置日志模拟器，用于生成测试数据和演示。

### 生成模拟数据

```bash
# 生成 10 条模拟手术记录
npm run simulator -- --count 10

# 生成 5 个手术室
npm run simulator -- --rooms 5

# 指定输出格式（json/csv/log）
npm run simulator -- --count 5 --format json

# 生成过去 30 天的数据
npm run simulator -- --count 50 --days 30
```

### 实时模拟（HTTP 推送）

启动 HTTP 服务器，实时向 API 推送模拟日志。

```bash
# 启动模拟器服务器（默认端口 3001）
npm run simulator -- --http

# 自定义端口
npm run simulator -- --http --port 3002

# 推送到指定 API 地址
npm run simulator -- --http --api-url http://localhost:3000
```

### 生成单条日志

```bash
# 生成单条模拟日志
npm run simulator -- --single

# 指定手术室
npm run simulator -- --single --room OR-001

# 指定状态
npm run simulator -- --single --status SURGERY_IN_PROGRESS
```

## REST API 文档

### 手术室接口 `/api/rooms`

#### GET /api/rooms

获取所有手术室列表。

```bash
curl http://localhost:3000/api/rooms
```

**响应**：
```json
{
  "success": true,
  "data": [
    {
      "id": "OR-001",
      "name": "手术室 1",
      "roomNumber": "001",
      "status": "IN_USE",
      "currentSession": {
        "id": "sess_001",
        "patientName": "张三",
        "surgeryName": "腹腔镜胆囊切除术",
        "status": "SURGERY_IN_PROGRESS"
      }
    }
  ],
  "total": 1
}
```

#### GET /api/rooms/:id

获取单个手术室详情。

```bash
curl http://localhost:3000/api/rooms/OR-001
```

**响应**：包含手术室信息、当前会话、历史会话列表。

#### GET /api/rooms/:id/sessions

获取指定手术室的历史手术记录。

```bash
# 基本查询
curl http://localhost:3000/api/rooms/OR-001/sessions

# 按状态过滤
curl "http://localhost:3000/api/rooms/OR-001/sessions?status=SURGERY_ENDED"

# 分页查询
curl "http://localhost:3000/api/rooms/OR-001/sessions?limit=10&offset=0"
```

#### POST /api/rooms

创建新手术室。

```bash
curl -X POST http://localhost:3000/api/rooms \
  -H "Content-Type: application/json" \
  -d '{
    "id": "OR-001",
    "name": "手术室 1",
    "roomNumber": "001",
    "location": "门诊楼3层",
    "roomType": "STANDARD",
    "capacity": 1
  }'
```

#### PUT /api/rooms/:id

更新手术室信息。

```bash
curl -X PUT http://localhost:3000/api/rooms/OR-001 \
  -H "Content-Type: application/json" \
  -d '{
    "name": "一号手术室",
    "status": "CLEANING"
  }'
```

#### DELETE /api/rooms/:id

删除手术室（进行中的手术无法删除）。

```bash
curl -X DELETE http://localhost:3000/api/rooms/OR-001
```

### 手术记录接口 `/api/sessions`

#### GET /api/sessions

获取手术记录列表（支持分页和过滤）。

```bash
# 基本查询
curl http://localhost:3000/api/sessions

# 按状态过滤
curl "http://localhost:3000/api/sessions?status=SURGERY_IN_PROGRESS"

# 按手术室过滤
curl "http://localhost:3000/api/sessions?roomId=OR-001"

# 按急诊类型过滤
curl "http://localhost:3000/api/sessions?isEmergency=true"

# 按日期范围过滤
curl "http://localhost:3000/api/sessions?startTimeFrom=2024-01-01&startTimeTo=2024-01-31"

# 按主刀医生过滤
curl "http://localhost:3000/api/sessions?surgeonId=dr_001"

# 分页查询
curl "http://localhost:3000/api/sessions?limit=20&offset=0"
```

#### GET /api/sessions/stats

获取统计摘要。

```bash
# 全局统计
curl http://localhost:3000/api/sessions/stats

# 指定日期范围
curl "http://localhost:3000/api/sessions/stats?startTimeFrom=2024-01-01&startTimeTo=2024-01-31"
```

**响应**：
```json
{
  "success": true,
  "data": {
    "total": 100,
    "byStatus": {
      "SCHEDULED": 10,
      "PATIENT_IN": 5,
      "ANESTHESIA_INDUCING": 3,
      "SURGERY_IN_PROGRESS": 12,
      "SURGERY_ENDED": 65,
      "ANESTHESIA_RECOVERING": 2,
      "PATIENT_OUT": 3
    },
    "emergencyCount": 15,
    "scheduledCount": 10,
    "completedCount": 68,
    "averageDuration": 7200000,
    "overtimeCount": 5,
    "roomUtilization": [
      { "roomId": "OR-001", "totalSessions": 25, "totalDuration": 3600000, "utilization": 0.75 }
    ]
  }
}
```

#### GET /api/sessions/:id

获取单条手术记录详情。

```bash
curl http://localhost:3000/api/sessions/sess_001
```

#### POST /api/sessions

创建新手术记录。

```bash
curl -X POST http://localhost:3000/api/sessions \
  -H "Content-Type: application/json" \
  -d '{
    "roomId": "OR-001",
    "patient": {
      "id": "p001",
      "name": "张三",
      "gender": "MALE",
      "age": 45
    },
    "surgery": {
      "name": "腹腔镜胆囊切除术",
      "surgeonName": "李医生",
      "anesthesiologistName": "王医生",
      "estimatedDuration": 120
    },
    "scheduledStartTime": "2024-01-15T08:00:00Z",
    "isEmergency": false
  }'
```

#### PUT /api/sessions/:id/status

更新手术状态。

```bash
curl -X PUT http://localhost:3000/api/sessions/sess_001/status \
  -H "Content-Type: application/json" \
  -d '{
    "status": "SURGERY_IN_PROGRESS",
    "operator": "护士长",
    "reason": "患者麻醉完成，开始手术"
  }'
```

**状态转换规则**：
- SCHEDULED → PATIENT_IN
- PATIENT_IN → ANESTHESIA_INDUCING
- ANESTHESIA_INDUCING → SURGERY_IN_PROGRESS
- SURGERY_IN_PROGRESS → SURGERY_ENDED
- SURGERY_ENDED → ANESTHESIA_RECOVERING
- ANESTHESIA_RECOVERING → PATIENT_OUT

#### DELETE /api/sessions/:id

删除手术记录（进行中的手术无法删除）。

```bash
curl -X DELETE http://localhost:3000/api/sessions/sess_001
```

### 日志接收接口 `/api/logs`

#### POST /api/logs

接收 JSON 格式手麻日志。

```bash
curl -X POST http://localhost:3000/api/logs \
  -H "Content-Type: application/json" \
  -d '{
    "sessionId": "sess_001",
    "roomId": "OR-001",
    "patient": {
      "id": "p001",
      "name": "张三",
      "gender": "MALE",
      "age": 45
    },
    "surgery": {
      "id": "sur_001",
      "name": "腹腔镜胆囊切除术",
      "surgeonName": "李医生"
    },
    "status": "SURGERY_IN_PROGRESS",
    "scheduledStartTime": "2024-01-15T08:00:00Z",
    "isEmergency": false
  }'
```

#### POST /api/logs/csv

接收 CSV 格式手麻日志。

```bash
curl -X POST http://localhost:3000/api/logs/csv \
  -H "Content-Type: application/json" \
  -d '{
    "logs": "sessionId,roomId,patientId,patientName,gender,age,bedNumber,diagnosis,surgeryId,surgeryName,surgeryType,surgeonId,surgeonName,anesthesiologistId,anesthesiologistName,surgeryLevel,estimatedDuration,status,scheduledStartTime,isEmergency\nsess_001,OR-001,p001,张三,MALE,45,B001,胆囊炎,sur_001,腹腔镜胆囊切除术,LAPAROSCOPIC,dr_001,李医生,an_001,王医生,LEVEL2,120,SURGERY_IN_PROGRESS,2024-01-15T08:00:00Z,false"
  }'
```

#### POST /api/logs/batch

批量导入多个日志文件。

```bash
curl -X POST http://localhost:3000/api/logs/batch \
  -H "Content-Type: application/json" \
  -d '{
    "files": [
      {
        "name": "logs1.json",
        "content": "{...}",
        "format": "json"
      },
      {
        "name": "logs2.csv",
        "content": "...",
        "format": "csv"
      }
    ]
  }'
```

#### GET /api/logs/formats

获取支持的日志格式列表。

```bash
curl http://localhost:3000/api/logs/formats
```

## Socket.io 事件

客户端可订阅以下事件进行实时更新：

### 事件列表

| 事件名 | 说明 | 数据 |
|--------|------|------|
| `session:update` | 手术状态更新 | SurgerySession |
| `session:added` | 新增手术会话 | SurgerySession |
| `session:removed` | 手术会话删除 | { sessionId } |
| `room:update` | 手术室更新 | OperatingRoom |
| `room:added` | 新增手术室 | OperatingRoom |
| `room:removed` | 手术室删除 | { roomId } |
| `stats:update` | 统计数据更新 | Stats |
| `heartbeat` | 心跳检测 | { timestamp } |

### 订阅示例

```javascript
const socket = io('http://localhost:3000');

// 订阅手术状态更新
socket.on('session:update', (session) => {
  console.log('手术状态更新:', session);
});

// 订阅所有手术室更新
socket.on('room:update', (room) => {
  console.log('手术室更新:', room);
});

// 订阅统计更新
socket.on('stats:update', (stats) => {
  console.log('统计更新:', stats);
});
```

## 开发

```bash
# 开发模式（监视编译）
npm run dev

# 运行测试
npm test

# 运行 lint
npm run lint

# TypeScript 类型检查
npm run lint
```

## 测试

```bash
# 运行所有测试
npm test

# 运行特定测试文件
npm test -- src/engine/or-repository.test.ts

# 生成测试覆盖率报告
npm test -- --coverage
```

## 项目截图

截图请查看 `docs/screenshot.png`。

## 许可证

ISC

---

## 支持作者

如果您觉得这个项目对您有帮助，欢迎打赏支持！
Wechat:gdgdmp
![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| 币种 | 地址 |
|------|------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |