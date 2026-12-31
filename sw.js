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
  "assets/DatText-BqBtUcdv.css": "sha384-z+yXfY7CKCYiF4oiSL8r/I4dRVbtr+EfzKeHpgxzhakhxMQpzea21Q2B306/T+Xv",
  "assets/DatText-DvuZPgLd.js": "sha384-+pOVxtrQYl1zUTcVb1nHTwnTKwqV5As/JnFHcr9tvhHVI+ZB7XSNEL4511Io+f0d",
  "assets/index-D_XJOMX4.js": "sha384-f016WH4/ci/NP0QfTr/AP3kzqSdErq3W3zB197JA3YDHqvOBKfDdqYGOH7aEdiqT",
  "assets/index-Db-KDasR.css": "sha384-yM6FHNXyTGiErcS+saeShN0u1uUKezC6jDv1f2urxZFlqIhHHyL2R5/Pjl+8d0+c",
  "icons/apple-touch-icon.png": "sha384-jZdUQ/ExPSQORxiqcddznq2x/mmKrBioB40IBx8OatkVsASoINU073JySUoQTAqk",
  "icons/icon-192.png": "sha384-2fxCohehPy0kAk5wx+eo6zwlCKHi/F7kOLaND0y/kycrCqrqkcjuTLfjIECQ0W6I",
  "icons/icon-512.png": "sha384-NF6dKQRpWfhDs+3Db2T44/6MQUww9rGe7fB9x1YlyrW2Rx6cwvtmWucaZT25LEw4",
  "icons/icon-maskable-512.png": "sha384-VERLyIfRYGkNHCn8MO12/fax/M46xau2R0lQEwfDO7RQhPjY1d9jK4IpLzkfnss2",
  "icons/icon.svg": "sha384-LIej3RrJJnuKt6Q4Hw372uX9Uc7cuVVPIJRaiwdfEgLWdWomyalUKQz6jF0nmvAN",
  "./": "sha384-AsgU93T3F00qoj6TfCo04i1CvYZVyCtMoZW405uvhoRhErtbah3YSTtc+k1LHGgA",
  "manifest.webmanifest": "sha384-ExqQ6ikgpfIS4Ya9N7XfFX9ecQRaJ7cb7itqCfPWzAiVahtYv5+8wMLYXS0CrPJZ",
  "td_web.json": "sha384-SpDF2XpwOHMm05bgjzqlHLAUjxiLjtyn5NhO8BaFAgummH/5AF3eScC8vd3WoaqE",
  "td_web.tox": "sha384-8Yx7feJrAd6HMv9h5ddAuUsJ+8ueNKb9CCTi80eLtxVFeDj33bgRCHRN/DzWA1JA"
} // {"./": "sha384-…", "assets/index-….js": "sha384-…", …}, by their address from sw.js
const BUILD = "04205edc21fb"

const WAIT_MS = 3000

const scope = self.registration.scope
const address = (file) => new URL(file, scope).href
// the origin's caches are shared by every site on it (all of <user>.github.io): the names hold whose they are
const MINE = `td-web offline ${scope} `
const COPY = MINE + BUILD
const files = new Set(Object.keys(FILES).map(address))

self.addEventListener('install', (event) => {
  // no page needs the old copy: the one thing a page loads later is the editor of a text DAT, a moment after the first
  // text it shows (useDatTextEditor), and it says so when that did not come
  void self.skipWaiting()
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
