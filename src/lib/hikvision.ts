/**
 * Hikvision ISAPI client with HTTP Digest Auth
 * Connects to Hikvision access control terminals to fetch attendance events
 */
import { createHash } from "crypto";

// Config from environment variables
function getConfig() {
  return {
    ip: process.env.HIKVISION_IP || "10.10.50.12",
    user: process.env.HIKVISION_USER || "admin",
    pass: process.env.HIKVISION_PASS || "",
  };
}

/** Parse WWW-Authenticate header for Digest Auth */
function parseDigestChallenge(header: string) {
  const params: Record<string, string> = {};
  const regex = /(\w+)="([^"]+)"/g;
  let match;
  while ((match = regex.exec(header)) !== null) {
    params[match[1]] = match[2];
  }
  // Also parse qop without quotes
  const qopMatch = header.match(/qop=(\S+)/);
  if (qopMatch && !params.qop) {
    params.qop = qopMatch[1].replace(/"/g, "");
  }
  return params;
}

function md5(str: string): string {
  return createHash("md5").update(str).digest("hex");
}

/** Build Digest Auth header */
function buildDigestHeader(
  method: string,
  uri: string,
  username: string,
  password: string,
  challenge: Record<string, string>,
  nc: number
): string {
  const realm = challenge.realm || "";
  const nonce = challenge.nonce || "";
  const qop = challenge.qop || "auth";
  const cnonce = md5(Math.random().toString() + Date.now().toString());
  const ncHex = nc.toString(16).padStart(8, "0");

  const ha1 = md5(`${username}:${realm}:${password}`);
  const ha2 = md5(`${method}:${uri}`);
  const response = md5(`${ha1}:${nonce}:${ncHex}:${cnonce}:${qop}:${ha2}`);

  return `Digest username="${username}", realm="${realm}", nonce="${nonce}", uri="${uri}", qop=${qop}, nc=${ncHex}, cnonce="${cnonce}", response="${response}"`;
}

/** Fetch with HTTP Digest Auth */
async function digestFetch(
  url: string,
  method: string,
  body: string | null,
  username: string,
  password: string,
  timeoutMs = 15000
): Promise<{ status: number; data: unknown }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    // Step 1: Initial request to get challenge
    const initResp = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body,
      signal: controller.signal,
    });

    if (initResp.status !== 401) {
      // Some devices don't require auth or already authenticated
      const data = await initResp.json();
      return { status: initResp.status, data };
    }

    const wwwAuth = initResp.headers.get("www-authenticate") || "";
    if (!wwwAuth.toLowerCase().startsWith("digest")) {
      return { status: 401, data: { error: "Server requires non-Digest auth" } };
    }

    const challenge = parseDigestChallenge(wwwAuth);
    const uri = new URL(url).pathname + new URL(url).search;

    // Step 2: Authenticated request
    const authHeader = buildDigestHeader(method, uri, username, password, challenge, 1);
    const authResp = await fetch(url, {
      method,
      headers: {
        "Content-Type": "application/json",
        Authorization: authHeader,
      },
      body,
      signal: controller.signal,
    });

    const data = await authResp.json();
    return { status: authResp.status, data };
  } finally {
    clearTimeout(timer);
  }
}

export interface HikvisionEvent {
  time: string;
  employeeNoString?: string;
  employeeNo?: number;
  currentVerifyMode?: string;
  name?: string;
  major?: number;
  minor?: number;
}

export interface FetchEventsResult {
  success: boolean;
  events: HikvisionEvent[];
  totalMatches: number;
  error?: string;
}

/** Fetch access control events from Hikvision device */
export async function fetchHikvisionEvents(
  startDate: string,
  endDate: string,
  onProgress?: (fetched: number, total: number) => void
): Promise<FetchEventsResult> {
  const config = getConfig();

  if (!config.pass) {
    return { success: false, events: [], totalMatches: 0, error: "HIKVISION_PASS no configurado en variables de entorno" };
  }

  const url = `http://${config.ip}/ISAPI/AccessControl/AcsEvent?format=json`;
  const allEvents: HikvisionEvent[] = [];
  let totalMatches = 0;
  let position = 0;
  const pageSize = 30;

  try {
    while (true) {
      const body = JSON.stringify({
        AcsEventCond: {
          searchID: "mnemosine-sync",
          searchResultPosition: position,
          maxResults: pageSize,
          major: 0,
          minor: 0,
          startTime: `${startDate}T00:00:00`,
          endTime: `${endDate}T23:59:59`,
        },
      });

      const { status, data } = await digestFetch(url, "POST", body, config.user, config.pass, 20000);

      if (status === 401) {
        return { success: false, events: [], totalMatches: 0, error: "Credenciales incorrectas (401)" };
      }

      if (status !== 200) {
        return {
          success: false,
          events: allEvents,
          totalMatches,
          error: `HTTP ${status}: ${JSON.stringify(data).slice(0, 200)}`,
        };
      }

      const eventData = (data as Record<string, unknown>)?.AcsEvent as Record<string, unknown> | undefined;
      if (!eventData) {
        return { success: false, events: allEvents, totalMatches, error: "Respuesta inesperada del dispositivo" };
      }

      totalMatches = (eventData.totalMatches as number) || 0;
      const infoList = (eventData.InfoList as HikvisionEvent[]) || [];

      if (infoList.length === 0) break;

      allEvents.push(...infoList);
      onProgress?.(allEvents.length, totalMatches);

      if (allEvents.length >= totalMatches) break;
      position += pageSize;

      // Safety limit
      if (allEvents.length >= 100000) break;
    }

    return { success: true, events: allEvents, totalMatches };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("abort") || msg.includes("timeout")) {
      return { success: false, events: [], totalMatches: 0, error: `Timeout al conectar con ${config.ip} — verifica que sea accesible desde el servidor` };
    }
    if (msg.includes("ECONNREFUSED") || msg.includes("EHOSTUNREACH") || msg.includes("ENOTFOUND") || msg.includes("fetch failed")) {
      return {
        success: false,
        events: [],
        totalMatches: 0,
        error: `No se puede conectar a ${config.ip}. El dispositivo debe ser accesible desde el servidor (Vercel). Configura port forwarding o usa HIKVISION_IP con la IP pública.`,
      };
    }
    return { success: false, events: [], totalMatches: 0, error: msg };
  }
}

/** Test connection to Hikvision device */
export async function testHikvisionConnection(): Promise<{ ok: boolean; message: string; ip: string }> {
  const config = getConfig();
  try {
    const url = `http://${config.ip}/ISAPI/AccessControl/AcsEvent?format=json`;
    const body = JSON.stringify({
      AcsEventCond: {
        searchID: "test",
        searchResultPosition: 0,
        maxResults: 1,
        major: 0,
        minor: 0,
        startTime: "2026-01-01T00:00:00",
        endTime: "2026-01-01T23:59:59",
      },
    });
    const { status } = await digestFetch(url, "POST", body, config.user, config.pass, 10000);
    if (status === 200) return { ok: true, message: "Conexión exitosa", ip: config.ip };
    if (status === 401) return { ok: false, message: "Credenciales incorrectas", ip: config.ip };
    return { ok: false, message: `HTTP ${status}`, ip: config.ip };
  } catch {
    return { ok: false, message: `No se puede conectar a ${config.ip}`, ip: config.ip };
  }
}
