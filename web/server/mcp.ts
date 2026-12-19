// Thin client for the hirist MCP (streamable HTTP, stateless, JSON-RPC over SSE).
const URL_ = process.env.HIRIST_MCP_URL ?? 'https://www.hirist.com/hiristTechground/mcp';

const cache = new Map<string, { at: number; value: unknown }>();
const TTL = 30 * 60 * 1000;
let rpcId = 0;

export async function callTool<T = any>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const key = process.env.HIRIST_KEY;
  if (!key) throw new Error('HIRIST_KEY missing — put it in .env');

  const cacheKey = name + JSON.stringify(args);
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < TTL) return hit.value as T;

  const t0 = Date.now();
  const res = await fetch(URL_, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++rpcId, method: 'tools/call', params: { name, arguments: args } }),
  });
  const raw = await res.text();
  if (!res.ok) throw new Error(`MCP ${name} HTTP ${res.status}: ${raw.slice(0, 200)}`);

  // Response is SSE: pick the last `data:` line; fall back to plain JSON.
  const dataLines = raw.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim());
  const msg = JSON.parse(dataLines.length ? dataLines[dataLines.length - 1] : raw);
  if (msg.error) throw new Error(`MCP ${name}: ${msg.error.message}`);
  const result = msg.result;
  const text: string = result?.content?.find((c: any) => c.type === 'text')?.text ?? '';
  if (result?.isError) throw new Error(`MCP ${name}: ${text.slice(0, 300)}`);

  let value: unknown;
  try { value = JSON.parse(text); } catch { value = text; }
  cache.set(cacheKey, { at: Date.now(), value });
  console.log(`[mcp] ${name} ${Date.now() - t0}ms`);
  return value as T;
}

export const sqlStr = (s: string) => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "''")}'`;

export async function sql<T = any>(query: string): Promise<T[]> {
  const r = await callTool<{ rows: T[] }>('run_sql', { sql: query });
  return r.rows ?? [];
}
