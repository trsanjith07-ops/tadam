import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { ArticleText, ContactForm } from '../../components/HelpPanel'
import { PageTitle } from '../../components/PageHero'
import { Field } from '../../components/ui'
import { articles, searchArticles } from '../../content/help'

const groups = ['Tracking', 'Sending', 'Delivery', 'Problems'] as const
export function Help() {
  const [q, setQ] = useState('')
  const found = q.trim() ? searchArticles(q) : articles
  return (
    <>
      <title>Help | Tadam</title>
      <PageTitle title="How can we help?" />
      <div className="wrap pt-8">
        <Field label="Search the help articles" className="max-w-2xl">{(p) => <input {...p} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="For example: late, label, cancel" className="field" />}</Field>
        <p className="sr-only" aria-live="polite">{found.length} articles</p>
        {!found.length && <div className="mt-8"><p>No article has these words. Try one word, or write to us below.</p><button type="button" onClick={() => setQ('')} className="btn-quiet mt-4">Show all articles</button></div>}
        <div className="mt-12 grid gap-x-12 gap-y-12 md:grid-cols-2">
          {groups.filter((g) => found.some((a) => a.group === g)).map((g) => <section key={g}><h2 className="t-small">{g}</h2><ul className="mt-2 border-t border-line">{found.filter((a) => a.group === g).map((a) => <li key={a.slug} className="border-b border-line"><Link to={`/help/${a.slug}`} className="block py-3.5 underline-offset-4 hover:text-trail hover:underline">{a.title}</Link></li>)}</ul></section>)}
        </div>
      </div>
      <section id="contact" className="section mt-20 bg-mist"><div className="wrap grid gap-10 lg:grid-cols-12"><div className="lg:col-span-5"><h2 className="t-section">Write to us</h2><p className="mt-4 max-w-[40ch]">Your message goes to our staff. They read it during the working day. This is not a live chat.</p></div><div className="lg:col-span-6 lg:col-start-7"><ContactForm /></div></div></section>
    </>
  )
}

export function HelpArticle() {
  const { slug } = useParams()
  const a = articles.find((x) => x.slug === slug)
  if (!a) return <><PageTitle title="We have no article at this address">It may have a new name. The search on the help page finds it by its words.</PageTitle><div className="wrap pt-6 pb-24"><Link to="/help" className="btn-quiet">Go to help</Link></div></>
  return (
    <>
      <title>{`${a.title} | Tadam`}</title>
      <div className="wrap pt-10"><Link to="/help" className="link">All help articles</Link></div>
      <article className="wrap pt-8 pb-16"><h1 className="t-page max-w-[24ch]">{a.title}</h1><div className="mt-7 text-lg"><ArticleText article={a} /></div></article>
      <div className="wrap"><div className="grid gap-10 border-t border-line py-14 md:grid-cols-2">
        <div><h2 className="t-small">More about {a.group.toLowerCase()}</h2><ul className="mt-2">{articles.filter((x) => x.group === a.group && x !== a).map((x) => <li key={x.slug} className="py-1.5"><Link to={`/help/${x.slug}`} className="link">{x.title}</Link></li>)}</ul></div>
        <div><h2 className="t-small">Not the answer?</h2><p className="mt-2">Send us a message and leave a phone number or email.</p><Link to="/help#contact" className="btn-quiet mt-4">Write to us</Link></div>
      </div></div>
    </>
  )
}
