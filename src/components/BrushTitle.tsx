import { useEffect, useId, useState, type CSSProperties } from "react";

// Reveal the actual Yuji Boku text. Each guide follows the pen across a 160-unit em.
// The masks are temporary, so the final typesetting is native, even when zooming.
const guides: Record<string, string[]> = {
  今: ["M77 26 Q42 93 3 122", "M65 22 Q95 51 145 118", "M51 82 L98 82", "M44 106 Q105 94 99 116 Q89 151 57 160"],
  天: ["M30 41 L122 41", "M24 86 L128 82", "M67 41 Q90 120 17 154", "M71 83 Q109 136 144 147"],
  想: ["M10 55 L65 54", "M43 20 Q58 42 49 106", "M51 53 L11 102 M49 60 L70 85", "M75 36 L79 95 M71 42 L125 35 L122 104", "M80 60 L112 59 M84 80 L115 78 M80 96 L123 94", "M33 115 L40 156 M55 108 Q76 154 129 147 L110 115", "M78 108 L99 125 M110 106 L143 120"],
  怎: ["M67 23 L24 76", "M52 52 L125 46", "M70 49 L67 103 M70 69 L116 65 M70 88 L115 85", "M35 113 L37 151 M52 105 Q70 151 135 147 L114 112", "M76 110 L100 127 M104 104 L143 120"],
  麼: ["M69 28 L85 45 M28 49 L139 45", "M35 50 Q40 109 16 154", "M45 68 L88 66 M68 50 L69 109 M69 67 L45 106 M68 65 L87 93", "M95 68 L138 68 M108 51 L111 108 M110 67 L87 109 M109 64 L144 106", "M79 102 L56 123 L107 128 M105 109 L57 151 L118 144 M101 122 L127 154"],
  練: ["M52 28 L28 66 M12 62 L48 85", "M60 55 L18 107 L63 95 M53 80 L68 106", "M37 102 L48 154 M14 123 L23 151 M53 115 L62 135", "M70 47 L138 47 M98 28 L100 145 L77 141", "M75 66 L81 104 M76 70 L137 66 L128 102 M85 85 L123 81 M80 107 L132 98", "M105 100 L58 145 M104 103 L144 145"],
  "？": ["M43 66 Q49 30 100 38 Q143 55 95 81 L77 111", "M66 126 L71 138"],
};

function PenMask({ id, strokes }: { id: string; strokes: string[] }) {
  return <svg width="0" height="0" aria-hidden="true" className="ink-stencil">
    <defs>
      <mask id={id} maskUnits="objectBoundingBox" maskContentUnits="objectBoundingBox" x="0" y="0" width="1" height="1">
        <g transform="scale(.00625)" fill="none" stroke="white" strokeWidth="31" strokeLinecap="round" strokeLinejoin="round">
          {strokes.map((d, j) => <path key={j} d={d} pathLength={1}
            style={{ "--step": j / strokes.length } as CSSProperties} />)}
        </g>
        <rect width="1" height="1" fill="white" />
      </mask>
    </defs>
  </svg>;
}

export function BrushTitle({ text }: { text: string }) {
  const question = text === "今天想怎麼練？";
  const lines = question ? ["今天想", "怎麼練？"] : [text.slice(0, 2), text.slice(2)];
  const prefix = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const [writing, setWriting] = useState(question);
  useEffect(() => {
    if (!question || !writing) return;
    const timer = setTimeout(() => setWriting(false), 1800);
    return () => clearTimeout(timer);
  }, [question, writing]);

  return lines.map((line, i) => <span className="ink-line" key={i}>
    {Array.from(line, (letter, j) => {
      const index = j + (i ? lines[0].length : 0);
      const id = "stroke-" + prefix + index;
      const mask = question && writing && guides[letter];
      return <span key={j} className="ink-letter" style={{ "--i": index } as CSSProperties}>
        {mask && <PenMask id={id} strokes={mask} />}
        <span className="ink-face" style={mask ? { "--stroke": "url(#" + id + ")" } as CSSProperties : undefined}>{letter}</span>
      </span>;
    })}
    {i === 1 && <svg className="ink-arrow" aria-hidden="true" viewBox="0 0 166 44" fill="none">
      <path pathLength="1" d="M4 36C42 19 95 10 155 11M130 2C140 5 148 8 160 11Q142 19 133 32" />
      <path pathLength="1" d="M14 39Q52 21 139 14 M132 5L159 12L131 31" />
    </svg>}
  </span>);
}
