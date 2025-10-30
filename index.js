import express from "express";
import cors from "cors";
import expressWs from "express-ws";
import os from "os";

const PORT = 3001;

const app = express();

expressWs(app);

app.use(cors());

app.use(express.json());

const connectedClients = {};

const payments = {};

app.ws("/api/pos/:deviceId/purchase", (ws, request) => {
  const { deviceId } = request.params;
  ws.on("message", (message) => {
    console.log(`Purchase request: ${message}`);
    const data = JSON.parse(message);
    if (!data.amount) return;
    payments[deviceId] = { ws, amount: data.amount };
  });
  ws.on("close", () => {
    console.log("WebSocket closed");
    delete payments[deviceId];
  });
  ws.on("error", (error) => {
    console.log("WebSocket error", error);
    delete payments[deviceId];
  });
});

app.get("/api/pos/:deviceId/purchase/amount", async (request, response) => {
  const amount = payments[request.params.deviceId]?.amount || null;
  response.json({ code: 200, data: amount });
});

app.post("/api/pos/:deviceId/purchase/result", async (request, response) => {
  console.log("Send purchase result");
  const ws = payments[request.params.deviceId]?.ws;
  if (ws) ws.send(JSON.stringify(request.body));
  response.json({ code: 200 });
});

app.post("/api/pos/:deviceId/register", async (request, response) => {
  const id = request.params.deviceId;
  const { deviceName } = request.body;
  connectedClients[id] = { deviceName };
  console.log("Client connected", { id, deviceName });
  response.json({ code: 200 });
});

app.post("/api/pos/:deviceId/unregister", async (request, response) => {
  const id = request.params.deviceId;
  delete connectedClients[id];
  console.log("Client disconnected", { id });
  response.json({ code: 200 });
});

app.get("/api/devices", async (_request, response) => {
  const payload = Object.entries(connectedClients).map(
    ([id, { deviceName }]) => ({ id, name: deviceName })
  );
  response.json(payload);
});

app.listen(PORT, () => {
  const getAddress = () => {
    const networkInterfaces = os.networkInterfaces();
    const addressInfo = Object.values(networkInterfaces)
      .flat()
      .find(
        (addressInfo) => addressInfo.family === "IPv4" && !addressInfo.internal
      );
    return addressInfo?.address;
  };
  let address = getAddress();
  console.log(`Server listening: ${address}:${PORT}`);
  setInterval(() => {
    const currentAddress = getAddress();
    if (currentAddress && currentAddress !== address) {
      console.log(`IP Address was changed to: ${currentAddress}:${PORT}`);
      address = currentAddress;
    }
  }, 1000);
});
