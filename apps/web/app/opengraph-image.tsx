import { ImageResponse } from 'next/og';

export const alt = 'ChatWithDoc — chat with your documents and verify every answer against its source';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

/**
 * Pull the reading face so the card is set in the same type as the edition
 * it advertises. Network at request time, so it degrades to Satori's default
 * face if Google Fonts is unreachable — the stone/ink palette still carries.
 */
async function loadGaramond(): Promise<ArrayBuffer | null> {
  try {
    const css = await fetch('https://fonts.googleapis.com/css2?family=EB+Garamond:wght@400', {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
      cache: 'force-cache',
    }).then((r) => r.text());
    const url = css.match(/src: url\((https:\/\/[^)]+\.(?:woff2?|ttf))\)/)?.[1];
    if (!url) return null;
    return await fetch(url, { cache: 'force-cache' }).then((r) => r.arrayBuffer());
  } catch {
    return null;
  }
}

export default async function OpengraphImage() {
  const garamond = await loadGaramond();

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          background: '#e7e7e2',
          color: '#1a1a17',
          padding: '96px',
          fontFamily: garamond ? 'EB Garamond' : 'serif',
        }}
      >
        <div style={{ display: 'flex', width: 96, height: 3, background: '#1a1a17', marginBottom: 44 }} />
        <div style={{ display: 'flex', fontSize: 92, letterSpacing: '-0.02em' }}>ChatWithDoc</div>
        <div
          style={{
            display: 'flex',
            fontSize: 34,
            color: '#56564d',
            marginTop: 28,
            maxWidth: 780,
            lineHeight: 1.4,
          }}
        >
          Chat with your documents — and verify every answer against the exact page it came from.
        </div>
        <div style={{ display: 'flex', fontSize: 24, color: '#9e2b25', marginTop: 56 }}>
          lemma&nbsp;&nbsp;]&nbsp;&nbsp;reading
        </div>
      </div>
    ),
    {
      ...size,
      fonts: garamond
        ? [{ name: 'EB Garamond', data: garamond, weight: 400 as const, style: 'normal' as const }]
        : [],
    },
  );
}
