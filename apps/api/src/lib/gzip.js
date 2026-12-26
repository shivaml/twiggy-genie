import zlib from "node:zlib";

export function compressMessages(messages) {
  const json = JSON.stringify(messages);
  return zlib.gzipSync(Buffer.from(json, "utf-8"));
}

export function decompressMessages(blob) {
  if (!blob) return [];
  const buf = Buffer.isBuffer(blob) ? blob : Buffer.from(blob);
  const json = zlib.gunzipSync(buf).toString("utf-8");
  return JSON.parse(json);
}
