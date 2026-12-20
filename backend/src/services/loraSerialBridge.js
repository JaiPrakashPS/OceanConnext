require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const axios = require('axios');
const { SerialPort } = require('serialport');
const { ReadlineParser } = require('@serialport/parser-readline');

const BAUD_RATE = Number(process.env.LORA_SERIAL_BAUD || 115200);
const PORT_BASE = `http://localhost:${process.env.PORT || 5000}/api/v1`;
const GATEWAY_URL = process.env.LORA_GATEWAY_API_URL || `${PORT_BASE}/sos/lora/gateway`;
const DEVICE_TOKEN = process.env.LORA_DEVICE_TOKEN || '';
const RECONNECT_DELAY_MS = 5000;
const MAX_SEEN_IDS = 500;

const processedMessageIds = new Set();

const rememberMessageId = (id) => {
  if (processedMessageIds.size >= MAX_SEEN_IDS) {
    const oldest = processedMessageIds.values().next().value;
    processedMessageIds.delete(oldest);
  }
  processedMessageIds.add(id);
};

async function detectSerialPortPath() {
  if (process.env.LORA_SERIAL_PORT) {
    return process.env.LORA_SERIAL_PORT;
  }
  const ports = await SerialPort.list();
  if (!ports || ports.length === 0) return null;

  // Prefer common ESP32 USB-to-UART bridges (CP210x, CH340, FTDI, Espressif)
  const match = ports.find((p) =>
    /cp210|ch340|usb|serial|espressif|silicon labs|ftdi/i.test(
      `${p.manufacturer || ''} ${p.friendlyName || ''} ${p.pnpId || ''}`
    )
  );
  return (match || ports[0]).path;
}

async function handleSerialLine(rawLine) {
  const line = String(rawLine || '').trim();
  if (!line || !line.startsWith('{')) return;

  let packet;
  try {
    packet = JSON.parse(line);
  } catch {
    return;
  }

  if (packet.event && packet.event !== 'sos_received') return;
  if (!packet.messageId) return;

  if (processedMessageIds.has(packet.messageId)) {
    console.log(`[LoRa Gateway] Duplicate packet ignored: ${packet.messageId}`);
    return;
  }

  try {
    const res = await axios.post(
      GATEWAY_URL,
      {
        event: packet.event || 'sos_received',
        messageId: packet.messageId,
        emergencyType: packet.emergencyType || 'other',
        lat: packet.lat ?? null,
        lng: packet.lng ?? null,
        message: packet.message || '',
        rssi: packet.rssi ?? null,
        gatewayId: process.env.LORA_GATEWAY_ID || 'laptop-usb-gateway',
      },
      {
        headers: {
          'X-Device-Token': DEVICE_TOKEN,
          'Content-Type': 'application/json',
        },
        timeout: 8000,
      }
    );

    rememberMessageId(packet.messageId);
    console.log(
      `[LoRa Gateway] Forwarded ${packet.messageId} (RSSI: ${packet.rssi ?? 'n/a'}) -> ${res.status}`
    );
  } catch (err) {
    const status = err.response?.status;
    const msg = err.response?.data?.message || err.message;
    console.error(`[LoRa Gateway] Failed to forward ${packet.messageId} (${status || 'net'}): ${msg}`);
  }
}

function startSerialBridge() {
  if (!DEVICE_TOKEN) {
    console.warn('[LoRa Gateway] Warning: LORA_DEVICE_TOKEN is not set. Gateway requests will be rejected.');
  }

  let activePort = null;
  let reconnectTimer = null;
  let stopped = false;

  const scheduleReconnect = () => {
    if (stopped || reconnectTimer) return;
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, RECONNECT_DELAY_MS);
  };

  const connect = async () => {
    if (stopped) return;
    try {
      const portPath = await detectSerialPortPath();
      if (!portPath) {
        console.log('[LoRa Gateway] No USB serial port detected for ESP32-2. Retrying in 5s...');
        scheduleReconnect();
        return;
      }

      console.log(`[LoRa Gateway] Opening ${portPath} at ${BAUD_RATE} baud...`);
      const port = new SerialPort({ path: portPath, baudRate: BAUD_RATE, autoOpen: false });
      activePort = port;

      const parser = port.pipe(new ReadlineParser({ delimiter: '\n' }));
      parser.on('data', (line) => {
        handleSerialLine(line).catch((e) =>
          console.error('[LoRa Gateway] Line handler error:', e.message)
        );
      });

      port.on('error', (err) => {
        console.error(`[LoRa Gateway] Serial error on ${portPath}:`, err.message);
      });

      port.on('close', () => {
        console.warn(`[LoRa Gateway] Serial port ${portPath} closed. Reconnecting in 5s...`);
        activePort = null;
        scheduleReconnect();
      });

      port.open((err) => {
        if (err) {
          console.error(`[LoRa Gateway] Unable to open ${portPath}:`, err.message);
          activePort = null;
          scheduleReconnect();
        } else {
          console.log(`[LoRa Gateway] Connected to ESP32-2 on ${portPath}. Listening for LoRa JSON...`);
        }
      });
    } catch (err) {
      console.error('[LoRa Gateway] Port discovery error:', err.message);
      scheduleReconnect();
    }
  };

  connect();

  return {
    stop: () => {
      stopped = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (activePort && activePort.isOpen) {
        activePort.close();
      }
    },
  };
}

if (require.main === module) {
  startSerialBridge();
}

module.exports = { startSerialBridge, handleSerialLine };
