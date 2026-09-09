import { ImageResponse } from 'next/og';

export const size = { width: 32, height: 32 };
export const contentType = 'image/png';

// The imprint mark: an ink initial in a hairline frame on stone paper.
// Square corners, regular weight — the Variorum world at favicon scale.
export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#e7e7e2',
          color: '#1a1a17',
          border: '2px solid #1a1a17',
          fontSize: 21,
          fontWeight: 400,
          // Satori ships no serif and honours no font stack here, so the "C"
          // renders in its default sans. Acceptable at 32px; a serif face would
          // mean bundling a font just for the favicon.
        }}
      >
        C
      </div>
    ),
    { ...size },
  );
}
