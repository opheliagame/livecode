import dgram from "node:dgram";
import { WebSocketServer } from "ws";

const UDP_PORT = 12345; // Matches ~visualsAddress in SuperCollider
const WS_PORT = 8081; // Matches Hydra ws:// connection

const wss = new WebSocketServer({ port: WS_PORT });
console.log(`WebSocket Server listening on ws://localhost:${WS_PORT}`);

const udpServer = dgram.createSocket("udp4");

udpServer.on("message", (msg) => {
  const str = msg.toString("ascii");

  // Broadcast to connected Hydra browser clients
  wss.clients.forEach((client) => {
    if (client.readyState === 1) {
      client.send(JSON.stringify({ address: "/op/onset/trigger", raw: str }));
    }
  });
});

udpServer.bind(UDP_PORT, () => {
  console.log(`UDP Server listening for SuperCollider on port ${UDP_PORT}`);
});
