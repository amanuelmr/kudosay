import { ImageResponse } from 'next/og';
import { previewFonts } from '../../../../lib/fonts.ts';
import { formatOneDecimal } from '../../../../lib/format.ts';
import type { PreviewData } from '../../../../lib/preview.ts';

// Small text is Figtree and Noto; Benaiah is the heading face only.
const small = 'Figtree, Noto Ethiopic';
const width = 1200;
const height = 630;
const panelX = 780;
const colour = {
  ground: '#0D1013', panel: '#151A1F', hairline: '#24292E', text: '#F2F3F1',
  secondary: '#A9AFB7', green: '#1CBA79', starEmpty: '#3A424E', track: '#252B34',
};

function star(frac: number, i: number) {
  const points = Array.from({ length: 10 }, (_, p) => {
    const r = p % 2 ? 7.2 : 15;
    const a = -Math.PI / 2 + (p * Math.PI) / 5;
    return `${15 + r * Math.cos(a)},${15 + r * Math.sin(a)}`;
  }).join(' ');
  return (
    <svg key={i} width="30" height="30" viewBox="0 0 30 30" style={{ marginRight: 8 }}>
      <defs>
        <linearGradient id={`g${i}`} x1="0" x2="1" y1="0" y2="0">
          <stop offset={frac} stopColor={colour.green} />
          <stop offset={frac} stopColor={colour.starEmpty} />
        </linearGradient>
      </defs>
      <polygon points={points} fill={`url(#g${i})`} />
    </svg>
  );
}

/** The 1200×630 picture shown when a place or review link is shared. */
export async function drawPreview(d: PreviewData): Promise<ArrayBuffer> {
  const { fonts, wordmark } = previewFonts();
  const nameSize = Array.from(d.name).length <= 22 ? 92 : 60;
  const ethiopic = /\p{Script=Ethiopic}/u.test(d.name);
  const left = panelX + 65;
  const rounded = Math.round(d.average * 2) / 2;
  const at = (x: number, y: number) => ({ position: 'absolute' as const, left: x, top: y, display: 'flex' });
  const image = new ImageResponse(
    (
      <div style={{ display: 'flex', width, height, background: colour.ground, color: colour.text, fontFamily: 'Figtree, Benaiah, Noto Ethiopic', fontWeight: 600 }}>
        <div style={{ ...at(panelX, 0), width: width - panelX, height, background: colour.panel, borderLeft: `1px solid ${colour.hairline}` }} />
        <div style={{ ...at(80, 72), width: panelX - 136, display: 'block', lineClamp: 1, fontFamily: small, fontSize: 30, lineHeight: 1.2, color: colour.secondary }}>{d.context}</div>
        <div style={{ ...at(80, 137), width: panelX - 136, display: 'block', lineClamp: 3, fontSize: nameSize, fontWeight: 800, lineHeight: ethiopic ? 1.24 : 1.02, wordBreak: 'break-word' }}>{d.name}</div>
        <img src={wordmark} alt="" height={44} style={{ position: 'absolute', left: 80, top: height - 114 }} />
        {d.showAggregate ? (
          <>
            <div style={{ ...at(left - 6, 40), fontSize: 150, fontWeight: 800, lineHeight: 1.2 }}>{formatOneDecimal(d.average)}</div>
            <div style={at(left, 213)}>{[0, 1, 2, 3, 4].map((i) => star(Math.max(0, Math.min(1, rounded - i)), i))}</div>
            <div style={{ ...at(left, 255), fontFamily: small, fontSize: 28, color: colour.secondary }}>{d.countLabel}</div>
            {[5, 4, 3, 2, 1].map((stars, row) => {
              const cy = 372 + row * 43;
              const n = d.distribution[stars - 1] ?? 0;
              return (
                <div key={stars} style={at(left, cy - 15)}>
                  <div style={{ display: 'flex', width: 35, fontSize: 24, lineHeight: 1.2, color: colour.secondary }}>{String(stars)}</div>
                  <div style={{ display: 'flex', width: 256, height: 10, marginTop: 10, borderRadius: 5, background: colour.track }}>
                    {n > 0 && d.count > 0 && (
                      <div style={{ display: 'flex', width: Math.max(10, (256 * n) / d.count), height: 10, borderRadius: 5, background: colour.text }} />
                    )}
                  </div>
                </div>
              );
            })}
          </>
        ) : (
          <div style={{ ...at(left, 130), width: width - panelX - 130, flexDirection: 'column' }}>
            <div style={{ display: 'flex', fontSize: d.count === 0 ? 36 : 44, fontWeight: 800, lineHeight: 1.22 }}>{d.countLabel}</div>
            {d.fewLabel && <div style={{ display: 'flex', marginTop: 14, fontFamily: small, fontSize: 28, lineHeight: 1.36, color: colour.secondary }}>{d.fewLabel}</div>}
          </div>
        )}
      </div>
    ),
    { width, height, fonts },
  );
  return image.arrayBuffer();
}
