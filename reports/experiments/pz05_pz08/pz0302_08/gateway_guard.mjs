// Installed RC gateway guard (v1.0.0-rc2)
export const RC_VERSION = 'v1.0.0-rc2';
export function checkFrame(rawStr, limitBytes, opId) {
  const bytes = Buffer.byteLength(rawStr, 'utf8');
  if (bytes > limitBytes) return { accepted: false, code: 'ERR_FRAME_LIMIT', bytes, opId };
  try {
    const d = JSON.parse(rawStr);
    if (!d || d.type !== 'TELEMETRY') return { accepted: false, code: 'ERR_SCHEMA', bytes, opId };
    return { accepted: true, code: 'OK', bytes, opId };
  } catch {
    return { accepted: false, code: 'ERR_INVALID_JSON', bytes, opId };
  }
}
