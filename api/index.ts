import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApp } from '../server.ts';

type ExpressApp = Awaited<ReturnType<typeof createApp>>;
let cachedAppPromise: Promise<ExpressApp> | null = null;

function getAppInstance(): Promise<ExpressApp> {
  if (!cachedAppPromise) {
    cachedAppPromise = createApp({ enableVite: false });
  }
  return cachedAppPromise;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const app = await getAppInstance();
  return new Promise<void>((resolve) => {
    res.once('finish', resolve);
    res.once('close', resolve);
    (app as unknown as (rq: IncomingMessage, rs: ServerResponse) => void)(req, res);
  });
}
