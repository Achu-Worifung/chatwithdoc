import { ImageResponse } from 'next/og';

export const alt = 'ChatWithDoc — chat with your documents';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
          justifyContent: 'center',
          background: '#111827',
          color: 'white',
          padding: '80px',
          fontFamily: 'sans-serif',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 72,
            height: 72,
            borderRadius: 14,
            background: 'white',
            color: '#111827',
            fontSize: 40,
            fontWeight: 700,
            marginBottom: 40,
          }}
        >
          C
        </div>
        <div style={{ display: 'flex', fontSize: 64, fontWeight: 700 }}>ChatWithDoc</div>
        <div style={{ display: 'flex', fontSize: 32, color: '#9ca3af', marginTop: 20 }}>
          Upload a document. Ask it questions. Get cited answers.
        </div>
      </div>
    ),
    { ...size },
  );
}
