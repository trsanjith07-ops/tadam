// Screenshots of the main pages: node scripts/shots.mjs [folder]
import { chromium } from 'playwright';
const out = process.argv[2] ?? '../.local/shots', base = 'http://127.0.0.1:8030';
const b = await chromium.launch();
const ex = await (await fetch(`${base}/api/v1/track/examples`)).json();
const pages = { home: '/', track: '/track', way: `/track/${ex.on_its_way}`, late: `/track/${ex.late}`, many: `/track?numbers=${ex.on_time},${ex.late},TDM999999999`, lost: '/nowhere' };
await Promise.all([[1440, 900], [360, 780]].map(async ([w, h]) => {
  const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await Promise.all(Object.entries(pages).map(async ([n, u]) => {
    const p = await c.newPage();
    p.on('console', (m) => m.type() === 'error' && console.log(w, n, m.text().slice(0, 200))); p.on('pageerror', (e) => console.log(w, n, 'ERR', e.message));
    await p.goto(base + u, { waitUntil: 'networkidle' });
    await p.waitForTimeout(1200);
    if (n === 'home') { await p.screenshot({ path: `${out}/home-top-${w}.png` }); for (let y = 0; y < 9000; y += 500) { await p.mouse.wheel(0, 500); await p.waitForTimeout(50); } await p.waitForTimeout(3000); await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(100); }
    const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (over > 0) console.log(w, n, 'sideways', over);
    if (n === 'home') await p.emulateMedia({ reducedMotion: 'reduce' }), await p.reload({ waitUntil: 'networkidle' });
    await p.screenshot({ path: `${out}/${n}-${w}.png`, fullPage: true });
  }));
}));
await b.close();
