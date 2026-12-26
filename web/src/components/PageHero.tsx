import type { ReactNode } from 'react'
import { Photo } from './Photo'

/** The photo at the top of a page, with the title on the forest side. */
export function PageHero({ photo, title, children }: { photo: string; title: string; children?: ReactNode }) {
  return (
    <section className="on-dark relative overflow-hidden bg-forest text-white no-print">
      <Photo name={photo} className="absolute inset-y-0 right-0 h-full w-full object-cover object-[50%_30%] md:w-[62%] md:object-[50%_40%]" />
      <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgb(11_59_52/0)_12%,rgb(11_59_52/0.88)_48%,#0b3b34_78%)] md:bg-[linear-gradient(to_right,#0b3b34_38%,rgb(11_59_52/0.92)_43%,rgb(11_59_52/0.55)_51%,rgb(11_59_52/0.18)_59%,rgb(11_59_52/0)_66%)]" />
      <div className="wrap relative flex h-[300px] flex-col justify-end pb-6 md:h-[340px] md:justify-center md:pb-0">
        <h1 className="t-page max-w-[18ch]">{title}</h1>
        {children && <p className="mt-3 max-w-[40ch] text-lg text-pretty md:text-xl">{children}</p>}
      </div>
    </section>
  )
}

/** Title without a photo, for quiet pages. */
export function PageTitle({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="wrap pt-12 md:pt-20"><h1 className="t-page max-w-[24ch]">{title}</h1>{children && <p className="mt-4 max-w-[60ch] text-lg text-muted">{children}</p>}</div>
}
