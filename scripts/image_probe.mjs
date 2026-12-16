export function parseImageDimensions(buf) {
  if (!buf || buf.length < 24) return null;
  // PNG
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { format: 'png', width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  // GIF
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46) {
    return { format: 'gif', width: buf.readUInt16LE(6), height: buf.readUInt16LE(8) };
  }
  // WebP
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP' && buf.length >= 30) {
    const chunk = buf.toString('ascii', 12, 16);
    if (chunk === 'VP8X') {
      const w = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
      const h = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
      return { format: 'webp', width: w, height: h };
    }
    if (chunk === 'VP8 ' && buf[23] === 0x9d && buf[24] === 0x01 && buf[25] === 0x2a) {
      return { format: 'webp', width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
    }
    if (chunk === 'VP8L' && buf[20] === 0x2f) {
      const bits = buf.readUInt32LE(21);
      return { format: 'webp', width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
  }
  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      while (i < buf.length && buf[i] === 0xff) i++;
      if (i >= buf.length) break;
      const marker = buf[i++];
      if (marker === 0xd8 || marker === 0xd9 || marker === 0x01) continue;
      if (i + 2 > buf.length) break;
      const len = buf.readUInt16BE(i);
      if (len < 2 || i + len > buf.length) break;
      if ((marker >= 0xc0 && marker <= 0xc3) || (marker >= 0xc5 && marker <= 0xc7) || (marker >= 0xc9 && marker <= 0xcb)) {
        return { format: 'jpeg', width: buf.readUInt16BE(i + 5), height: buf.readUInt16BE(i + 3) };
      }
      i += len;
    }
  }
  return null;
}

async function readPrefix(res, maxBytes = 262144) {
  if (!res.body) return Buffer.alloc(0);
  const reader = res.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (total < maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(Buffer.from(value.buffer, value.byteOffset, value.byteLength));
        total += value.byteLength;
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  return Buffer.concat(chunks, total);
}

export async function probeImageUrl(url, kind = 'photo') {
  const minW = kind === 'logo' ? 100 : 480;
  const minH = kind === 'logo' ? 100 : 240;
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/128.0.0.0 Safari/537.36',
        Accept: 'image/png,image/webp,image/jpeg,image/*,*/*;q=0.8',
      },
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) return { ok: false, reason: `HTTP ${res.status}` };
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (!ct.startsWith('image/')) return { ok: false, reason: `非图片类型 (${ct || 'unknown'})` };
    if (ct.includes('svg')) return { ok: true, width: 0, height: 0, format: 'svg' };
    const buf = await readPrefix(res);
    if (buf.length < 512) return { ok: false, reason: '图片文件过小' };
    const dim = parseImageDimensions(buf);
    if (dim && (dim.width < minW || dim.height < minH)) {
      return { ok: false, reason: `分辨率过低 (${dim.width}x${dim.height}，要求 >= ${minW}x${minH})` };
    }
    return { ok: true, width: dim?.width || 0, height: dim?.height || 0, format: dim?.format || ct };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message.slice(0, 60) : 'network_error' };
  }
}

export async function checkDraftImages(doc) {
  const targets = [];
  if (doc?.coverUrl && /^https?:\/\//i.test(doc.coverUrl)) {
    targets.push({ slot: 'coverUrl(Logo)', kind: 'logo', url: doc.coverUrl });
  }
  (doc?.contentBlocks || []).forEach((b, idx) => {
    if (b?.type === 'image' && b.url && /^https?:\/\//i.test(b.url)) {
      targets.push({ slot: `#${idx + 1}`, kind: 'photo', url: b.url });
    }
    if (b?.type === 'gallery' && Array.isArray(b.images)) {
      b.images.forEach((im, gIdx) => {
        if (im?.url && /^https?:\/\//i.test(im.url)) {
          targets.push({ slot: `#${idx + 1}[${gIdx + 1}]`, kind: 'photo', url: im.url });
        }
      });
    }
  });
  const results = await Promise.all(targets.map(async (t) => ({ ...t, ...(await probeImageUrl(t.url, t.kind)) })));
  return { total: results.length, failed: results.filter((r) => !r.ok), results };
}
