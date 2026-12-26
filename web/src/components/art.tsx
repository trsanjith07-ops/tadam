/** Our own drawings in the brand colours. All are decoration beside text, so they are hidden from screen readers. */
const g = { deep: '#072A25', forest: '#0B3B34', mid: '#5E8A7F', soft: '#A9C4BB', pale: '#DDE8E3', box: '#D9A066', boxDark: '#B97F48', sun: '#F3C06B', white: '#fff' }

function Parcel({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return <g transform={`translate(${x} ${y}) scale(${s})`}><rect width="26" height="22" fill={g.box} /><rect x="10" width="6" height="22" fill={g.boxDark} /></g>
}
const Wheel = ({ x, y, r = 11 }: { x: number; y: number; r?: number }) => <g><circle cx={x} cy={y} r={r} fill={g.deep} /><circle cx={x} cy={y} r={r * 0.42} fill={g.soft} /></g>

export function ServiceArt({ code, className }: { code: string; className?: string }) {
  return (
    <svg viewBox="0 0 400 220" className={className} aria-hidden="true" preserveAspectRatio="xMidYMax slice">
      {code === 'SUNRISE' && <>
        <rect width="400" height="220" fill="#F8EBD6" /><circle cx="272" cy="150" r="62" fill={g.sun} />
        <path d="M0 150Q70 118 150 142T310 138T400 128V220H0Z" fill={g.soft} /><path d="M0 172H400V220H0Z" fill={g.forest} />
        <path d="M20 196H70M100 196H150M180 196H230M260 196H310M340 196H390" stroke={g.mid} strokeWidth="3" />
        <path d="M60 150V96M60 108Q42 104 36 88Q54 88 60 104Q68 84 86 84Q82 104 60 110" stroke={g.mid} strokeWidth="5" fill={g.mid} />
        <Parcel x={121} y={104} s={1.35} />
        <path d="M118 140H160L172 158H198L190 112" fill="none" stroke={g.deep} strokeWidth="8" strokeLinejoin="round" strokeLinecap="round" /><path d="M182 112H202" stroke={g.deep} strokeWidth="6" strokeLinecap="round" />
        <path d="M148 138Q150 100 163 96Q174 98 172 112L190 120" fill="none" stroke={g.mid} strokeWidth="13" strokeLinecap="round" strokeLinejoin="round" /><path d="M156 134L172 136L170 154" fill="none" stroke={g.forest} strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" /><circle cx="168" cy="80" r="12" fill={g.forest} /><path d="M170 82H181" stroke={g.soft} strokeWidth="6" />
        <Wheel x={128} y={166} r={14} /><Wheel x={202} y={166} r={14} />
      </>}
      {code === 'DAY' && <>
        <rect width="400" height="220" fill={g.pale} /><circle cx="318" cy="46" r="22" fill={g.sun} />
        <path d="M0 172V92H52V64H104V112H140V48H196V100H236V76H290V118H330V88H400V172Z" fill={g.soft} />
        {[14, 32, 66, 84, 152, 172, 250, 268, 346, 366].map((x, i) => <path key={x} d={`M${x} ${104 + (i % 3) * 5}v10m0 12v10`} stroke={g.pale} strokeWidth="8" />)}
        <path d="M0 172H400V220H0Z" fill={g.forest} /><path d="M20 196H70M100 196H150M180 196H230M260 196H310M340 196H390" stroke={g.mid} strokeWidth="3" />
        <path d="M112 100Q112 92 120 92H216L248 124L262 130Q268 133 268 140V164H112Z" fill={g.white} /><path d="M208 100L230 124H208Z" fill={g.mid} /><path d="M112 140H268V164H112Z" fill={g.mid} /><path d="M196 92V164" stroke={g.pale} strokeWidth="2" />
        <Wheel x={144} y={166} r={15} /><Wheel x={236} y={166} r={15} />
      </>}
      {code === 'SAVER' && <>
        <rect width="400" height="220" fill="#E9EFEC" /><path d="M0 140L70 74L128 126L196 56L286 136L340 96L400 142V220H0Z" fill={g.soft} /><path d="M0 158Q90 124 190 152T400 142V220H0Z" fill={g.mid} />
        <path d="M0 176H400V220H0Z" fill={g.forest} /><path d="M20 198H70M100 198H150M180 198H230M260 198H310M340 198H390" stroke={g.mid} strokeWidth="3" />
        <rect x="92" y="84" width="142" height="78" fill={g.white} /><path d="M92 146H234V162H92Z" fill={g.soft} /><path d="M240 104H272Q280 104 284 112L296 136V162H240Z" fill={g.deep} /><path d="M252 112H270L282 134H252Z" fill={g.soft} />
        <Parcel x={110} y={110} s={1.6} /><Parcel x={160} y={119} s={1.2} /><Wheel x={122} y={168} r={14} /><Wheel x={156} y={168} r={14} /><Wheel x={266} y={168} r={14} />
      </>}
    </svg>
  )
}

export type Moment = 'pickup' | 'sort' | 'road' | 'station' | 'door'
export function MomentArt({ kind, className }: { kind: Moment; className?: string }) {
  return (
    <svg viewBox="0 0 120 84" className={className} aria-hidden="true">
      <path d="M4 78H116" stroke={g.soft} strokeWidth="2" />
      {kind === 'pickup' && <><rect x="16" y="22" width="44" height="56" fill={g.soft} /><path d="M12 22H64L58 10H18Z" fill={g.forest} /><rect x="24" y="38" width="28" height="40" fill={g.white} /><Parcel x={72} y={46} s={1.4} /></>}
      {kind === 'sort' && <><path d="M8 58H112V66H8Z" fill={g.forest} /><circle cx="22" cy="70" r="5" fill={g.mid} /><circle cx="60" cy="70" r="5" fill={g.mid} /><circle cx="98" cy="70" r="5" fill={g.mid} /><Parcel x={16} y={36} /><Parcel x={78} y={30} s={1.25} /><path d="M50 58V14H72V58" fill="none" stroke={g.mid} strokeWidth="5" /><rect x="55" y="16" width="12" height="7" fill={g.sun} /></>}
      {kind === 'road' && <><rect x="12" y="24" width="62" height="42" fill={g.soft} /><path d="M78 34H94L108 50V66H78Z" fill={g.forest} /><path d="M84 40H92L101 50H84Z" fill={g.white} /><Wheel x={30} y={68} r={9} /><Wheel x={92} y={68} r={9} /></>}
      {kind === 'station' && <><path d="M10 34L60 10L110 34V78H10Z" fill={g.forest} /><rect x="24" y="44" width="72" height="34" fill={g.pale} /><path d="M24 52H96M24 60H60" stroke={g.soft} strokeWidth="3" /><Parcel x={66} y={56} /><Parcel x={34} y={62} s={0.72} /></>}
      {kind === 'door' && <><rect x="34" y="8" width="50" height="70" fill={g.soft} /><rect x="40" y="14" width="38" height="64" fill={g.forest} /><circle cx="70" cy="48" r="3" fill={g.sun} /><rect x="48" y="22" width="22" height="16" fill={g.mid} /><Parcel x={82} y={56} /></>}
    </svg>
  )
}
