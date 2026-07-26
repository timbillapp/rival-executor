import { createApp } from "./app.js";

const port = Number(process.env.PORT || "3000");
const server = createApp();

server.listen(port, "0.0.0.0", () => {
  console.log(`[rival-executor] listening on 0.0.0.0:${port}`);
});

function shutdown(signal) {
  console.log(`[rival-executor] received ${signal}, shutting down`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
