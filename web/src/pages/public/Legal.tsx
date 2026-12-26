import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { PageTitle } from '../../components/PageHero'

function Page({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return <><title>{`${title} | Tadam`}</title><PageTitle title={title}>{intro}</PageTitle><div className="wrap pt-10 pb-24 [&_h2]:mt-10 [&_h2]:mb-3 [&_h2]:text-[22px] [&_h2]:font-medium [&_li]:mb-2 [&_p]:mb-4 [&_ul]:list-disc [&_ul]:pl-6"><div className="max-w-[68ch]">{children}</div></div></>
}

export const Privacy = () => (
  <Page title="Privacy" intro="Tadam is a demo company. The site runs on one computer and sends nothing to anybody else.">
    <h2>What we store</h2><ul><li>If you book: the names, phone numbers, addresses, contents and note that you enter.</li><li>If you write to us: your name, contact, topic, tracking number and message.</li></ul><p>Please do not enter details of real people. Invented ones work just as well.</p>
    <h2>Who can see it</h2><p>The staff area shows booking details and messages. The public tracking page never shows names, phone numbers or addresses. Proof of delivery shows only the initials of the receiver.</p>
    <h2>Cookies</h2><p>Visitors get no cookies. Staff get one cookie when they log in. It keeps them logged in for up to 8 hours and does nothing else. There are no trackers and no advertising.</p>
    <h2>How to delete it</h2><p>Everything is in the database on this computer. Deleting the demo data removes it completely. The README explains how.</p>
  </Page>
)
export const Terms = () => (
  <Page title="Terms" intro="The rules for sending a parcel with Tadam, a demo company. No real parcel is moved and no money is taken.">
    <h2>What you can send</h2><p>Parcels from 0.1 to 30 kg. Batteries alone, liquids over 1 litre, cash and weapons are not allowed. <Link to="/help/what-you-cannot-send" className="link">Read more about what you cannot send</Link></p>
    <h2>Price and payment</h2><p>The price is shown before you book and does not change afterwards. You pay at pickup.</p>
    <h2>Cancelling</h2><p>You can cancel with your booking reference until we pick up the parcel.</p>
    <h2>Promised time</h2><p>Each service has a promised date and time. A parcel is on time when the delivery scan is at or before that time. The tracking page shows the result.</p>
    <h2>Demo</h2><p>All of this describes how the demonstration works. It is not a contract, and no service is provided.</p>
  </Page>
)
export const Accessibility = () => (
  <Page title="Accessibility" intro="We want everybody to be able to use this site. Our goal is WCAG 2.2, level AA.">
    <h2>What we do</h2><ul><li>You can use every page with a keyboard, and the focus is always visible.</li><li>A link at the top skips to the content.</li><li>Colours have enough contrast, and a status always has a word.</li><li>The pages work at 200% zoom and on small phones.</li><li>If your device asks for less motion, the lines and panels appear at once.</li></ul>
    <h2>What is not perfect</h2><p>The network map is a picture. The same stations are in the list on the Locations page. We have tested with automatic tools and a keyboard, but not yet with people who use a screen reader every day.</p>
    <h2>Tell us</h2><p>If something does not work for you, <Link to="/help#contact" className="link">write to us</Link>.</p>
  </Page>
)
