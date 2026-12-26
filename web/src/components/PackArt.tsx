const c = { forest: '#0B3B34', mid: '#5E8A7F', soft: '#A9C4BB', pale: '#DDE8E3', box: '#D9A066', dark: '#B97F48' }
/** Four drawings for the packing advice. */
export function PackArt({ kind }: { kind: 'box' | 'fill' | 'tape' | 'label' }) {
  return (
    <svg viewBox="0 0 240 150" className="h-auto w-full max-w-[240px]" aria-hidden="true">
      <path d="M8 138H232" stroke={c.soft} strokeWidth="2" />
      {kind === 'box' && <><path d="M58 62H182V138H58Z" fill={c.box} /><path d="M58 62L34 34H96L112 62ZM182 62L206 34H144L128 62Z" fill={c.dark} /><rect x="92" y="78" width="56" height="60" fill={c.forest} /><path d="M66 128h18m-18 0l6-5m-6 5l6 5M174 128h-18m18 0l-6-5m6 5l-6 5" stroke="#fff" strokeWidth="2.5" fill="none" /></>}
      {kind === 'fill' && <><path d="M44 30H196V138H44Z" fill={c.box} /><path d="M54 40H186V128H54Z" fill={c.pale} />{[[66, 52], [90, 50], [116, 52], [142, 50], [172, 54], [66, 78], [174, 80], [66, 104], [172, 106], [90, 118], [118, 118], [146, 118]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="11" fill="#fff" stroke={c.soft} strokeWidth="2" />)}<rect x="86" y="66" width="68" height="38" fill={c.forest} /></>}
      {kind === 'tape' && <><path d="M44 58H196V138H44Z" fill={c.box} /><path d="M44 58L70 30H170L196 58Z" fill={c.dark} /><path d="M108 58H132V138H108ZM114 30H126L132 58H108Z" fill={c.pale} /><circle cx="204" cy="112" r="24" fill={c.mid} /><circle cx="204" cy="112" r="12" fill="#fff" /></>}
      {kind === 'label' && <><path d="M36 44H204V138H36Z" fill={c.box} /><rect x="76" y="60" width="88" height="62" fill="#fff" /><path d="M84 70h34M84 78h48" stroke={c.forest} strokeWidth="4" />{[84, 89, 96, 100, 107, 113, 118, 126, 131, 138, 143, 150].map((x, i) => <path key={x} d={`M${x} 92v20`} stroke={c.forest} strokeWidth={i % 3 ? 2 : 4} />)}</>}
    </svg>
  )
}
