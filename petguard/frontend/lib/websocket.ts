// WebSocket client for PetGuard
// 管理 WebSocket 连接、重连、消息分发

type MessageHandler = (data: any) => void;

interface WSClient {
  connect: (petId: string) => void;
  disconnect: () => void;
  on: (event: string, handler: MessageHandler) => void;
  off: (event: string, handler: MessageHandler) => void;
  send: (data: any) => void;
  isConnected: () => boolean;
}

const WS_BASE = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:8765';

export function createWSClient(): WSClient {
  let ws: WebSocket | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let handlers: Map<string, Set<MessageHandler>> = new Map();
  let petId: string = '';
  let connected = false;

  function connect(pid: string) {
    petId = pid;
    _doConnect();
  }

  function _doConnect() {
    if (ws?.readyState === WebSocket.OPEN) return;
    
    try {
      ws = new WebSocket(`${WS_BASE}/ws/${petId}`);
      
      ws.onopen = () => {
        connected = true;
        console.log('🔗 WebSocket 已连接:', petId);
        if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
      };
      
      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          const type = msg.type;
          
          // 分发到特定事件处理器
          if (handlers.has(type)) {
            handlers.get(type)!.forEach(h => h(msg));
          }
          
          // 也分发到 '*' 通配符
          if (handlers.has('*')) {
            handlers.get('*')!.forEach(h => h(msg));
          }
        } catch (e) {
          console.error('WebSocket 消息解析失败:', e);
        }
      };
      
      ws.onclose = () => {
        connected = false;
        console.log('🔌 WebSocket 断开，5秒后重连...');
        reconnectTimer = setTimeout(_doConnect, 5000);
      };
      
      ws.onerror = (err) => {
        console.error('WebSocket 错误:', err);
      };
    } catch (e) {
      console.error('WebSocket 连接失败:', e);
      reconnectTimer = setTimeout(_doConnect, 5000);
    }
  }

  function disconnect() {
    if (reconnectTimer) { clearTimeout(reconnectTimer); }
    if (ws) { ws.close(); ws = null; }
    connected = false;
  }

  function on(event: string, handler: MessageHandler) {
    if (!handlers.has(event)) handlers.set(event, new Set());
    handlers.get(event)!.add(handler);
  }

  function off(event: string, handler: MessageHandler) {
    handlers.get(event)?.delete(handler);
  }

  function send(data: any) {
    if (ws?.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(data));
    }
  }

  function isConnected() { return connected; }

  return { connect, disconnect, on, off, send, isConnected };
}
