import { connect } from "node:net";

/**
 * Test-only stand-in for Upstash's REST API: accepts the same `POST {url}/pipeline`
 * JSON body the production store sends, runs each command on a real Redis server over
 * RESP (one connection per request, like separate HTTP calls), and returns Upstash's
 * `[{ result } | { error }]` shape. Lets the real Lua admission script run on Redis.
 */
export function upstashShim(redisUrl: string): typeof fetch {
  const { hostname, port } = new URL(redisUrl);
  return (async (_url: string, init?: RequestInit) => {
    const commands = JSON.parse(String(init?.body)) as string[][];
    const results = await runCommands(hostname, Number(port || 6379), commands);
    return new Response(JSON.stringify(results), { status: 200 });
  }) as unknown as typeof fetch;
}

export async function redisCommand(redisUrl: string, ...args: string[]): Promise<unknown> {
  const { hostname, port } = new URL(redisUrl);
  const [reply] = await runCommands(hostname, Number(port || 6379), [args]);
  if (reply && "error" in reply) throw new Error(String(reply.error));
  return reply?.result;
}

function encode(args: string[]): string {
  return `*${args.length}\r\n` + args.map((a) => `$${Buffer.byteLength(a)}\r\n${a}\r\n`).join("");
}

type Parsed = { value: unknown; error?: string; end: number } | null;

function parse(buf: Buffer, start: number): Parsed {
  const lineEnd = buf.indexOf("\r\n", start);
  if (lineEnd === -1) return null;
  const type = String.fromCharCode(buf[start]!);
  const line = buf.toString("utf8", start + 1, lineEnd);
  const next = lineEnd + 2;
  switch (type) {
    case "+":
      return { value: line, end: next };
    case "-":
      return { value: null, error: line, end: next };
    case ":":
      return { value: Number(line), end: next };
    case "$": {
      const len = Number(line);
      if (len === -1) return { value: null, end: next };
      if (buf.length < next + len + 2) return null;
      return { value: buf.toString("utf8", next, next + len), end: next + len + 2 };
    }
    case "*": {
      const count = Number(line);
      if (count === -1) return { value: null, end: next };
      const items: unknown[] = [];
      let offset = next;
      for (let i = 0; i < count; i++) {
        const item = parse(buf, offset);
        if (!item) return null;
        items.push(item.value);
        offset = item.end;
      }
      return { value: items, end: offset };
    }
    default:
      throw new Error(`Unexpected RESP type ${type}`);
  }
}

function runCommands(host: string, port: number, commands: string[][]) {
  return new Promise<({ result: unknown } | { error: string })[]>((resolve, reject) => {
    const socket = connect(port, host);
    let buf = Buffer.alloc(0);
    const replies: ({ result: unknown } | { error: string })[] = [];
    socket.on("error", reject);
    socket.on("data", (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      let parsed = parse(buf, 0);
      while (parsed) {
        replies.push(parsed.error ? { error: parsed.error } : { result: parsed.value });
        buf = buf.subarray(parsed.end);
        parsed = buf.length ? parse(buf, 0) : null;
      }
      if (replies.length === commands.length) {
        socket.end();
        resolve(replies);
      }
    });
    socket.write(commands.map(encode).join(""));
  });
}
