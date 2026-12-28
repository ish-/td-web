/**
 * td-web with no network: the browser keeps a copy of the site's files and opens the page from it when the site
 * cannot be reached. TD on this machine or on the local network needs no internet, only the page did.
 *
 * The site comes first, always: a reload brings the newest page, as without this worker. The copy steps in when
 * the site is out of reach, answers with a server error, or takes longer than WAIT_MS (a router with no internet
 * behind it lets a request hang).
 *
 * scripts/offline.ts puts this file into the build as sw.js, with the build's files in place of the two names
 * in capitals; the dev server has none. Any change to a file of the site is a new sw.js, which the browser looks for
 * at every opening of the page: it fetches the files into a copy of their own, and the old copy goes once all are there.
 */
const FILES = {
  "assets/index-2seJHL18.js": "sha384-yrvAdjEdoJoQfsZWVodh7zyJEBBQ3iiv1iKFbYvoLTC60Br49RSJ3/3JdbOwN2pP",
  "assets/index-CSa7scV9.css": "sha384-d3iwCNGLAwXR8gg8XSsByHd1LNkzEnGVRN32JvkNOBS/Ouvnz6E/M3rBDo/dHZ9y",
  "icons/apple-touch-icon.png": "sha384-jZdUQ/ExPSQORxiqcddznq2x/mmKrBioB40IBx8OatkVsASoINU073JySUoQTAqk",
  "icons/icon-192.png": "sha384-2fxCohehPy0kAk5wx+eo6zwlCKHi/F7kOLaND0y/kycrCqrqkcjuTLfjIECQ0W6I",
  "icons/icon-512.png": "sha384-NF6dKQRpWfhDs+3Db2T44/6MQUww9rGe7fB9x1YlyrW2Rx6cwvtmWucaZT25LEw4",
  "icons/icon-maskable-512.png": "sha384-VERLyIfRYGkNHCn8MO12/fax/M46xau2R0lQEwfDO7RQhPjY1d9jK4IpLzkfnss2",
  "icons/icon.svg": "sha384-LIej3RrJJnuKt6Q4Hw372uX9Uc7cuVVPIJRaiwdfEgLWdWomyalUKQz6jF0nmvAN",
  "./": "sha384-kTMy1J8WusgmWo5WpxXV6eo1m7tgfQNZiZeh0opS8Pp9FXVESjh3WzIwR8eBu54C",
  "manifest.webmanifest": "sha384-ExqQ6ikgpfIS4Ya9N7XfFX9ecQRaJ7cb7itqCfPWzAiVahtYv5+8wMLYXS0CrPJZ",
  "td_web.json": "sha384-iDcZqe/LuVr4aJ6oLQrVIMChP55IQy/zhGhzsyUuzGR4RESQOZBRQtNy2KKG4MFb",
  "td_web.tox": "sha384-3rhOkw6nN9nOu8B5zCs46GWX9W+Vtgj85DcC6zXqrXuwa1qFcr642MNssxuhqp4c"
} // {"./": "sha384-…", "assets/index-….js": "sha384-…", …}, by their address from sw.js
const BUILD = "2531dd5c8ce6"

const WAIT_MS = 3000

const scope = self.registration.scope
const address = (file) => new URL(file, scope).href
// the origin's caches are shared by every site on it (all of <user>.github.io): the names hold whose they are
const MINE = `td-web offline ${scope} `
const COPY = MINE + BUILD
const files = new Set(Object.keys(FILES).map(address))

self.addEventListener('install', (event) => {
  void self.skipWaiting() // no page needs the old copy: the page is one script, it loads nothing of its build later
  // all or nothing, and by their hashes: just after a release the site's cache may still hand out a file of the
  // build before. The install fails then, and the browser tries again at the next opening
  event.waitUntil(caches.open(COPY).then((copy) => copy.addAll(
    Object.entries(FILES).map(([file, integrity]) => new Request(address(file), { integrity, cache: 'no-cache' })),
  )))
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const old = (await caches.keys()).filter((name) => name.startsWith(MINE) && name !== COPY)
    await Promise.all(old.map((name) => caches.delete(name)))
    await self.clients.claim() // the page that brought this worker gets the bridge's .tox from it as well
  })())
})

async function kept(file) {
  const copy = await caches.open(COPY)
  return copy.match(file, { ignoreVary: true })
}

async function siteFirst(request, file) {
  const site = fetch(request)
  const copy = await kept(file)
  if (!copy) return site
  const late = new Promise((resolve) => setTimeout(resolve, WAIT_MS))
  const answer = await Promise.race([site, late]).catch(() => undefined)
  return answer === undefined || answer.status >= 500 ? copy : answer
}

/** The hash is in the file's name: the copy is the file. */
async function copyFirst(request, file) {
  return (await kept(file)) ?? fetch(request)
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  url.search = '' // the page's own: ?host=, ?path=, ?panel=…
  url.hash = ''
  const file = url.href === address('index.html') ? address('./') : url.href
  if (!files.has(file)) return // TD's bridge, or anything else that is not of this build: the browser's own business
  event.respondWith(file.startsWith(address('assets/')) ? copyFirst(request, file) : siteFirst(request, file))
})
