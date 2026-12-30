import express, { type Request, type Response, type NextFunction } from "express";
import { registerRoutes } from "./routes";
import { createServer } from "http";

process.on("unhandledRejection", (err) => {
  console.error("Unhandled rejection:", err);
});

const app = express();

declare module "http" {
  interface IncomingMessage {
    rawBody: unknown;
  }
}

app.use(
  express.json({
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);
app.use(express.urlencoded({ extended: false }));

let ready: Promise<void> | null = null;

async function init() {
  if (ready) return ready;
  ready = (async () => {
    const httpServer = createServer(app);
    await registerRoutes(httpServer, app);
    app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
      const status = err.status || err.statusCode || 500;
      console.error("Serverless error:", err);
      if (!res.headersSent) res.status(status).json({ message: err.message || "Internal Server Error" });
    });
  })();
  return ready;
}

export default async function handler(req: Request, res: Response) {
  await init();
  return app(req, res);
}
