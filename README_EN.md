# Operating Room Command Center

Real-time operating room status dashboard — parses anesthesia/surgery system log timestamps, renders real-time OR swimlane diagrams, enabling anesthesia department directors and medical affairs staff to monitor surgery progress globally. Supports both CLI query and Web dashboard modes.

## Features

- **Real-time Monitoring**: WebSocket real-time push of surgery status changes
- **Swimlane Visualization**: ECharts-based Gantt chart displaying each OR's progress
- **CLI Tools**: Commands including status, history, summary, watch
- **Multi-format Support**: JSON and CSV anesthesia log parsing
- **Simulator**: Built-in log simulator for testing and demos

## Architecture

- **Backend**: Node.js + TypeScript + Express + Socket.io
- **Frontend**: Native HTML/CSS/JS + ECharts
- **Data Flow**: Anesthesia Log → Parser → In-memory Repository → Socket.io Push → Web Frontend

## Directory Structure

```
operating-room-command-center/
├── src/
│   ├── cli/          # Command-line tools
│   │   └── commands/ # status/history/summary/watch commands
│   ├── engine/       # State machine and data models
│   ├── parser/       # Log parsers (JSON/CSV)
│   ├── api/          # REST API + Socket.io
│   │   └── routes/   # rooms/sessions/logs routes
│   ├── simulator/    # Test data simulator
│   └── web/          # Web frontend
├── data/             # Data directory
├── logs/             # Logs directory
├── docs/             # Documentation and screenshots
├── README.md
└── package.json
```

## Installation

```bash
npm install
```

## Build

```bash
npm run build
```

## CLI Commands

### Global Options

| Option | Description |
|--------|-------------|
| `--help`, `-h` | Show help information |
| `--version`, `-v` | Show version number |
| `--json` | Output results in JSON format |

### status - View OR Status

View current status of all operating rooms in table format.

```bash
# View all OR statuses
npm run cli -- status

# Output in JSON format
npm run cli -- status --json

# Show only specified OR
npm run cli -- status --room OR-001

# Show detailed information
npm run cli -- status --verbose
```

**Output Format**:

| # | OR | Room Status | Patient | Surgery | Surgery Status | Duration |
|---|-----|-------------|---------|---------|----------------|-----------|
| 1 | OR-001 | In Use | Zhang San | Laparoscopic Cholecystectomy | Surgery In Progress | 1h 23m |

**Status Colors**:
- Green: In progress (SURGERY_IN_PROGRESS, ANESTHESIA_INDUCING)
- Yellow: Waiting (SCHEDULED, PATIENT_IN, ANESTHESIA_RECOVERING)
- Gray: Ended (SURGERY_ENDED, PATIENT_OUT)

### history - Query Historical Surgeries

Query historical surgery records with various filter conditions.

```bash
# View all historical records (default: latest 50)
npm run cli -- history

# Query by date range
npm run cli -- history --from 2024-01-01 --to 2024-01-31

# Filter by OR
npm run cli -- history --room OR-001

# Filter by status
npm run cli -- history --status SURGERY_ENDED

# Limit results
npm run cli -- history --limit 20

# Combined usage
npm run cli -- history --from 2024-01-01 --to 2024-01-31 --room OR-001 --limit 10

# JSON format output
npm run cli -- history --json
```

**Supported `--status` values**:

| Enum Value | Description |
|------------|-------------|
| SCHEDULED | Scheduled |
| PATIENT_IN | Patient In Room |
| ANESTHESIA_INDUCING | Anesthesia Inducing |
| SURGERY_IN_PROGRESS | Surgery In Progress |
| SURGERY_ENDED | Surgery Ended |
| ANESTHESIA_RECOVERING | Anesthesia Recovering |
| PATIENT_OUT | Patient Out |

### summary - Statistics Summary

Output surgery statistics summary including counts by status, OR utilization, etc.

```bash
# Default: all statistics
npm run cli -- summary

# Today's statistics
npm run cli -- summary --today

# Yesterday's statistics
npm run cli -- summary --yesterday

# This month's statistics
npm run cli -- summary --month

# JSON format output
npm run cli -- summary --json

# CSV export
npm run cli -- summary --export csv
```

**Output Content**:
- Top summary cards: Total surgeries, In Progress, Waiting, Completed
- Breakdown by status (with ASCII progress bars)
- Key metrics: Emergency count, Scheduled count, Completed count, Overtime count, Average duration
- OR utilization table (with utilization progress bars)

### watch - Real-time Monitoring

Real-time OR monitoring with automatic refresh at specified intervals.

```bash
# Default: refresh every 5 seconds
npm run cli -- watch

# Refresh every 10 seconds
npm run cli -- watch --interval 10

# Monitor specific OR only
npm run cli -- watch --room OR-001

# Exit: press `q` or `Ctrl+C`
```

## Web Dashboard Mode

Start the Web command center dashboard with real-time swimlane display.

```bash
# Start API server (default port 3000)
npm start

# Custom port
PORT=8080 npm start
```

After startup, access:
- Web Dashboard: `http://localhost:3000`
- API root: `http://localhost:3000/api`

### Web Dashboard Features

- **Swimlane Chart**: ECharts Gantt showing each OR's surgery progress
- **Real-time Updates**: Socket.io receiving status changes in real-time
- **Detail Modal**: Click surgery bar to show detailed information
- **Fullscreen Mode**: Press `F11` or click button to enter fullscreen
- **View Switching**: Support for global swimlane and single OR detail views

### Web Dashboard Command-line Parameters

| Parameter | Description | Default |
|-----------|-------------|---------|
| `--server-url` | Socket.io server address | `http://localhost:3000` |
| `--api-url` | REST API server address | `http://localhost:3000` |
| `--refresh-interval` | Auto-refresh interval (ms) | 30000 |
| `--no-fullscreen-hint` | Disable fullscreen hint | false |

**URL Parameter Example**:
```
http://localhost:3000/?server-url=http://localhost:3000&refresh-interval=60000
```

## Simulator

Built-in log simulator for generating test data and demos.

### Generate Mock Data

```bash
# Generate 10 mock surgery records
npm run simulator -- --count 10

# Generate 5 ORs
npm run simulator -- --rooms 5

# Specify output format (json/csv/log)
npm run simulator -- --count 5 --format json

# Generate data for past 30 days
npm run simulator -- --count 50 --days 30
```

### Real-time Simulation (HTTP Push)

Start HTTP server to push simulated logs to API in real-time.

```bash
# Start simulator server (default port 3001)
npm run simulator -- --http

# Custom port
npm run simulator -- --http --port 3002

# Push to specified API address
npm run simulator -- --http --api-url http://localhost:3000
```

### Generate Single Log

```bash
# Generate single mock log
npm run simulator -- --single

# Specify OR
npm run simulator -- --single --room OR-001

# Specify status
npm run simulator -- --single --status SURGERY_IN_PROGRESS
```

## REST API Documentation

### OR Interface `/api/rooms`

#### GET /api/rooms

Get list of all operating rooms.

```bash
curl http://localhost:3000/api/rooms
```

**Response**:
```json
{
  "success": true,
  "data": [
    {
      "id": "OR-001",
      "name": "Operating Room 1",
      "roomNumber": "001",
      "status": "IN_USE",
      "currentSession": {
        "id": "sess_001",
        "patientName": "Zhang San",
        "surgeryName": "Laparoscopic Cholecystectomy",
        "status": "SURGERY_IN_PROGRESS"
      }
    }
  ],
  "total": 1
}
```

#### GET /api/rooms/:id

Get details of a single operating room.

```bash
curl http://localhost:3000/api/rooms/OR-001
```

**Response**: Contains OR info, current session, historical session list.

#### GET /api/rooms/:id/sessions

Get historical surgery records for a specific OR.

```bash
# Basic query
curl http://localhost:3000/api/rooms/OR-001/sessions

# Filter by status
curl "http://localhost:3000/api/rooms/OR-001/sessions?status=SURGERY_ENDED"

# Paginated query
curl "http://localhost:3000/api/rooms/OR-001/sessions?limit=10&offset=0"
```

#### POST /api/rooms

Create a new operating room.

```bash
curl -X POST http://localhost:3000/api/rooms \
  -H "Content-Type: application/json" \
  -d '{
    "id": "OR-001",
    "name": "Operating Room 1",
    "roomNumber": "001",
    "location": "Outpatient Building 3F",
    "roomType": "STANDARD",
    "capacity": 1
  }'
```

#### PUT /api/rooms/:id

Update OR information.

```bash
curl -X PUT http://localhost:3000/api/rooms/OR-001 \
  -H "Content-Type: application/json" \
  -d '{
    "name": "OR 1",
    "status": "CLEANING"
  }'
```

#### DELETE /api/rooms/:id

Delete an OR (active surgeries cannot be deleted).

```bash
curl -X DELETE http://localhost:3000/api/rooms/OR-001
```

### Surgery Record Interface `/api/sessions`

#### GET /api/sessions

Get surgery record list (with pagination and filtering).

```bash
# Basic query
curl http://localhost:3000/api/sessions

# Filter by status
curl "http://localhost:3000/api/sessions?status=SURGERY_IN_PROGRESS"

# Filter by OR
curl "http://localhost:3000/api/sessions?roomId=OR-001"

# Filter by emergency type
curl "http://localhost:3000/api/sessions?isEmergency=true"

# Filter by date range
curl "http://localhost:3000/api/sessions?startTimeFrom=2024-01-01&startTimeTo=2024-01-31"

# Filter by surgeon
curl "http://localhost:3000/api/sessions?surgeonId=dr_001"

# Paginated query
curl "http://localhost:3000/api/sessions?limit=20&offset=0"
```

#### GET /api/sessions/stats

Get statistics summary.

```bash
# Global statistics
curl http://localhost:3000/api/sessions/stats

# Specify date range
curl "http://localhost:3000/api/sessions/stats?startTimeFrom=2024-01-01&startTimeTo=2024-01-31"
```

**Response**:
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

Get details of a single surgery record.

```bash
curl http://localhost:3000/api/sessions/sess_001
```

#### POST /api/sessions

Create a new surgery record.

```bash
curl -X POST http://localhost:3000/api/sessions \
  -H "Content-Type: application/json" \
  -d '{
    "roomId": "OR-001",
    "patient": {
      "id": "p001",
      "name": "Zhang San",
      "gender": "MALE",
      "age": 45
    },
    "surgery": {
      "name": "Laparoscopic Cholecystectomy",
      "surgeonName": "Dr. Li",
      "anesthesiologistName": "Dr. Wang",
      "estimatedDuration": 120
    },
    "scheduledStartTime": "2024-01-15T08:00:00Z",
    "isEmergency": false
  }'
```

#### PUT /api/sessions/:id/status

Update surgery status.

```bash
curl -X PUT http://localhost:3000/api/sessions/sess_001/status \
  -H "Content-Type: application/json" \
  -d '{
    "status": "SURGERY_IN_PROGRESS",
    "operator": "Head Nurse",
    "reason": "Patient anesthesia complete, surgery starting"
  }'
```

**Status Transition Rules**:
- SCHEDULED → PATIENT_IN
- PATIENT_IN → ANESTHESIA_INDUCING
- ANESTHESIA_INDUCING → SURGERY_IN_PROGRESS
- SURGERY_IN_PROGRESS → SURGERY_ENDED
- SURGERY_ENDED → ANESTHESIA_RECOVERING
- ANESTHESIA_RECOVERING → PATIENT_OUT

#### DELETE /api/sessions/:id

Delete a surgery record (active surgeries cannot be deleted).

```bash
curl -X DELETE http://localhost:3000/api/sessions/sess_001
```

### Log Reception Interface `/api/logs`

#### POST /api/logs

Receive JSON format anesthesia logs.

```bash
curl -X POST http://localhost:3000/api/logs \
  -H "Content-Type: application/json" \
  -d '{
    "sessionId": "sess_001",
    "roomId": "OR-001",
    "patient": {
      "id": "p001",
      "name": "Zhang San",
      "gender": "MALE",
      "age": 45
    },
    "surgery": {
      "id": "sur_001",
      "name": "Laparoscopic Cholecystectomy",
      "surgeonName": "Dr. Li"
    },
    "status": "SURGERY_IN_PROGRESS",
    "scheduledStartTime": "2024-01-15T08:00:00Z",
    "isEmergency": false
  }'
```

#### POST /api/logs/csv

Receive CSV format anesthesia logs.

```bash
curl -X POST http://localhost:3000/api/logs/csv \
  -H "Content-Type: application/json" \
  -d '{
    "logs": "sessionId,roomId,patientId,patientName,gender,age,bedNumber,diagnosis,surgeryId,surgeryName,surgeryType,surgeonId,surgeonName,anesthesiologistId,anesthesiologistName,surgeryLevel,estimatedDuration,status,scheduledStartTime,isEmergency\nsess_001,OR-001,p001,Zhang San,MALE,45,B001,Cholecystitis,sur_001,Laparoscopic Cholecystectomy,LAPAROSCOPIC,dr_001,Dr. Li,an_001,Dr. Wang,LEVEL2,120,SURGERY_IN_PROGRESS,2024-01-15T08:00:00Z,false"
  }'
```

#### POST /api/logs/batch

Batch import multiple log files.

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

Get list of supported log formats.

```bash
curl http://localhost:3000/api/logs/formats
```

## Socket.io Events

Clients can subscribe to the following events for real-time updates:

### Event List

| Event Name | Description | Data |
|------------|-------------|------|
| `session:update` | Surgery status update | SurgerySession |
| `session:added` | New surgery session added | SurgerySession |
| `session:removed` | Surgery session removed | { sessionId } |
| `room:update` | OR update | OperatingRoom |
| `room:added` | OR added | OperatingRoom |
| `room:removed` | OR removed | { roomId } |
| `stats:update` | Statistics update | Stats |
| `heartbeat` | Heartbeat | { timestamp } |

### Subscription Example

```javascript
const socket = io('http://localhost:3000');

// Subscribe to surgery status updates
socket.on('session:update', (session) => {
  console.log('Surgery status update:', session);
});

// Subscribe to all OR updates
socket.on('room:update', (room) => {
  console.log('OR update:', room);
});

// Subscribe to statistics updates
socket.on('stats:update', (stats) => {
  console.log('Statistics update:', stats);
});
```

## Development

```bash
# Development mode (watch compilation)
npm run dev

# Run tests
npm test

# Run lint
npm run lint

# TypeScript type checking
npm run lint
```

## Testing

```bash
# Run all tests
npm test

# Run specific test file
npm test -- src/engine/or-repository.test.ts

# Generate test coverage report
npm test -- --coverage
```

## Screenshots

See `docs/screenshot.png` for screenshots.

## License

ISC

---

## Support the Author

If you find this project helpful, feel free to buy me a coffee! ☕

![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| Chain | Address |
|-------|---------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
