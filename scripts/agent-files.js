import fs from 'node:fs'
import path from 'node:path'
import { loadEnv } from 'vite'
import { BAR } from '../src/data/barMenu.js'
import { DIETS } from '../src/data/diets.js'
import { RESTAURANT } from '../src/data/restaurantMenu.js'
import { ROOMS } from '../src/data/roomsMenu.js'
import { BRAND, HERO, HOTEL } from '../src/data/site.js'
import { AGENT_TOOLS, toRecords } from '../src/lib/agentTools.js'
import { dishPath, getDish, hasDetailPage, MENUS } from '../src/lib/dishes.js'
import { categoryAnchor, dietLabels, formatPrice, formatPriceRange, itemDiets, priceRange } from '../src/lib/menu.js'

/**
 * Vite plugin: after each build, writes everything search and AI agents read,
 * straight from src/data so it can never drift from the menu:
 *
 *   <route>.html   one page per route, with its own title, canonical link,
 *                  JSON-LD and the full text inside #root (React replaces it)
 *   <route>.md     the same content as Markdown (see .htaccess: Accept header)
 *   404.html       sent with a real 404 status for unknown addresses
 *   sitemap.xml, llms.txt, robots.txt's Sitemap line
 *   menu.json, mcp-tools.json   data for the MCP server (public/mcp.php)
 *   .well-known/mcp/server-card.json
 */

const CONFIGS = { restaurant: RESTAURANT, bar: BAR, rooms: ROOMS }
const PROTOCOL_VERSION = '2025-11-25'
const HOTEL_ID = `${HOTEL.url}/#hotel`

const esc = (text) =>
  String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

/** Drinks carry a placeholder diet, so only food shows one. */
const dietText = (item) => (hasDetailPage(item) ? dietLabels(itemDiets(item)) : '')

const priceText = (item) =>
  item.options?.length
    ? item.options.map((o) => `${o.label} ${formatPrice(o.price)}`).join(' / ')
    : formatPriceRange(priceRange(item))

/* JSON-LD ------------------------------------------------------------------ */

const address = {
  '@type': 'PostalAddress',
  streetAddress: HOTEL.street,
  addressLocality: HOTEL.city,
  addressRegion: HOTEL.region,
  postalCode: HOTEL.postalCode,
  addressCountry: 'IN',
}

function offers(item) {
  const offer = (price, name) => ({ '@type': 'Offer', ...(name && { name }), price, priceCurrency: 'INR' })
  return item.options?.length ? item.options.map((o) => offer(o.price, o.label)) : offer(item.price)
}

function menuItem(item, site) {
  const diets = itemDiets(item)
  return {
    '@type': 'MenuItem',
    name: item.name,
    ...(item.description && { description: item.description }),
    ...(hasDetailPage(item) && { url: site + dishPath(item.id) }),
    ...(hasDetailPage(item) &&
      diets.length === 1 &&
      diets[0] === 'veg' && { suitableForDiet: 'https://schema.org/VegetarianDiet' }),
    offers: offers(item),
  }
}

const breadcrumbs = (site, ...trail) => ({
  '@type': 'BreadcrumbList',
  itemListElement: [['Menu', '/'], ...trail].map(([name, route], i) => ({
    '@type': 'ListItem',
    position: i + 1,
    name,
    item: site + route,
  })),
})

function homeGraph(site) {
  const venue = (type, id, name, route, extra) => ({
    '@type': type,
    '@id': `${site}/#${id}`,
    name,
    url: site + route,
    hasMenu: `${site}${route}#menu`,
    image: `${site}/og-image.png`,
    telephone: HOTEL.phone,
    address,
    containedInPlace: { '@id': HOTEL_ID },
    ...extra,
  })
  return [
    {
      '@type': 'Hotel',
      '@id': HOTEL_ID,
      name: HOTEL.name,
      alternateName: 'SILK INN',
      url: `${HOTEL.url}/`,
      telephone: HOTEL.phone,
      email: HOTEL.email,
      image: `${site}/og-image.png`,
      logo: `${site}/icon-512.png`,
      address,
      sameAs: HOTEL.social.map((s) => s.href),
    },
    venue('Restaurant', 'cocoon', 'Cocoon Restaurant', '/restaurant', {
      servesCuisine: ['Indian', 'Bengali', 'Tandoor', 'Chinese', 'Continental'],
    }),
    venue('BarOrPub', 'bottoms-up', 'Bottoms Up', '/bar'),
    {
      '@type': 'WebSite',
      '@id': `${site}/#website`,
      name: `${BRAND.name} Malda — Digital Menu`,
      url: `${site}/`,
      inLanguage: 'en-IN',
      publisher: { '@id': HOTEL_ID },
    },
  ]
}

/* Pages -------------------------------------------------------------------- */

const contactLinks = [
  [`Phone: ${HOTEL.phoneText}`, `tel:${HOTEL.phone}`],
  [`Email: ${HOTEL.email}`, `mailto:${HOTEL.email}`],
  ...HOTEL.pages.map((p) => [p.label, p.href]),
  ...HOTEL.social.map((s) => [s.label, s.href]),
]
const addressText = `${HOTEL.name}, ${HOTEL.street}, ${HOTEL.city}, ${HOTEL.region} ${HOTEL.postalCode}, India`
const summary =
  'Digital menu of Hotel Silk Inn, Malda (West Bengal, India): the Cocoon restaurant, the Bottoms Up bar and in-room dining, with prices in Indian rupees.'

const footerHtml = `<footer><h2>Contact</h2><p>${esc(addressText)}</p><ul>${contactLinks
  .map(([label, href]) => `<li><a href="${esc(href)}">${esc(label)}</a></li>`)
  .join('')}</ul></footer>`
const footerMd = `## Contact\n\n${addressText}\n\n${contactLinks.map(([l, h]) => `- [${l}](${h})`).join('\n')}\n`

function homePage(site) {
  const menus = MENUS.map((m) => ({
    ...m,
    title: CONFIGS[m.id].intro.title,
    text: CONFIGS[m.id].intro.description,
    count: m.categories.reduce((n, c) => n + c.items.length, 0),
  }))
  return {
    route: '/',
    title: HERO.pageTitle,
    description: summary,
    graph: homeGraph(site),
    html: `<h1>${esc(BRAND.name)} Malda: restaurant, bar and room service menu</h1><p>${esc(summary)}</p>
<h2>Our menus</h2><ul>${menus
      .map((m) => `<li><a href="${m.route}">${esc(m.title)}</a>: ${esc(m.text)} ${m.count} items.</li>`)
      .join('')}</ul>${menus
      .map(
        (m) =>
          `<h2>${esc(m.title)}: sections</h2><ul>${m.categories
            .map((c) => `<li><a href="${m.route}#${categoryAnchor(c.id)}">${esc(c.title)}</a></li>`)
            .join('')}</ul>`,
      )
      .join('')}<p>${esc(BRAND.note)}</p>`,
    md: `# ${BRAND.name} Malda: restaurant, bar and room service menu\n\n> ${summary}\n\n## Our menus\n\n${menus
      .map((m) => `- [${m.title}](${site}${m.route}): ${m.text} ${m.count} items.`)
      .join('\n')}\n\n${BRAND.note}\n`,
  }
}

function menuPage(menu, site) {
  const { pageTitle, intro, gst, notice } = CONFIGS[menu.id]
  const url = site + menu.route
  const notes = [gst, notice].filter(Boolean).join('. ')
  const itemHtml = (item) => {
    const name = hasDetailPage(item) ? `<a href="${dishPath(item.id)}">${esc(item.name)}</a>` : esc(item.name)
    const diet = dietText(item)
    return `<li>${name}${diet && ` (${esc(diet)})`}: ${esc(priceText(item))}${item.description ? `. ${esc(item.description)}` : ''}</li>`
  }
  const itemMd = (item) => {
    const name = hasDetailPage(item) ? `[${item.name}](${site}${dishPath(item.id)})` : item.name
    const diet = dietText(item)
    return `- ${name}${diet && ` (${diet})`}: ${priceText(item)}${item.description ? `. ${item.description}` : ''}`
  }
  return {
    route: menu.route,
    title: pageTitle,
    description: `${intro.title} at Hotel Silk Inn, Malda: full menu with prices. ${intro.description}`,
    graph: [
      {
        '@type': 'Menu',
        '@id': `${url}#menu`,
        name: intro.title,
        description: intro.description,
        url,
        inLanguage: 'en-IN',
        hasMenuSection: menu.categories.map((c) => ({
          '@type': 'MenuSection',
          name: c.title,
          ...(c.note && { description: c.note }),
          url: `${url}#${categoryAnchor(c.id)}`,
          hasMenuItem: c.items.map((item) => menuItem(item, site)),
        })),
      },
      breadcrumbs(site, [intro.title, menu.route]),
    ],
    html: `<p><a href="/">All menus</a></p><h1>${esc(intro.title)}</h1><p>${esc(intro.description)}</p>${notes && `<p>${esc(notes)}</p>`}${menu.categories
      .map(
        (c) =>
          `<h2 id="${categoryAnchor(c.id)}">${esc(c.title)}</h2>${c.note ? `<p>${esc(c.note)}</p>` : ''}<ul>${c.items.map(itemHtml).join('')}</ul>`,
      )
      .join('\n')}`,
    md: `# ${intro.title}\n\n> ${intro.description}\n\n${notes && `${notes}\n\n`}${menu.categories
      .map((c) => `## ${c.title}\n\n${c.note ? `${c.note}\n\n` : ''}${c.items.map(itemMd).join('\n')}\n`)
      .join('\n')}`,
  }
}

function dishPage(item, menu, site) {
  const dish = getDish(item.id)
  const facts = [
    ['Price', priceText(item)],
    ['Diet', dietText(item)],
    ['Section', dish.category],
    ['Style', dish.style],
    ['Served at', dish.availability],
  ]
  const lead = dish.description ? `${dish.description} ` : ''
  return {
    route: dishPath(item.id),
    title: `${dish.name} — SILK INN Malda`,
    description: `${dish.name} (${dietText(item)}), ${priceText(item)}. ${lead}${CONFIGS[menu.id].intro.title}, Hotel Silk Inn, Malda.`,
    graph: [
      menuItem(item, site),
      breadcrumbs(site, [CONFIGS[menu.id].intro.title, menu.route], [dish.name, dishPath(item.id)]),
    ],
    html: `<p><a href="${menu.route}">${esc(CONFIGS[menu.id].intro.title)}</a></p><h1>${esc(dish.name)}</h1>${lead && `<p>${esc(lead.trim())}</p>`}<ul>${facts
      .map(([k, v]) => `<li>${k}: ${esc(v)}</li>`)
      .join('')}</ul>`,
    md: `# ${dish.name}\n\n${lead && `> ${lead.trim()}\n\n`}${facts.map(([k, v]) => `- ${k}: ${v}`).join('\n')}\n\nPart of the [${CONFIGS[menu.id].intro.title} menu](${site}${menu.route}).\n`,
  }
}

/* Output ------------------------------------------------------------------- */

function swap(html, pattern, replacement) {
  if (!pattern.test(html)) throw new Error(`agent-files: index.html no longer matches ${pattern}`)
  return html.replace(pattern, () => replacement)
}

function renderHtml(template, page, site) {
  const url = site + page.route
  let html = template
  html = swap(html, /<title>[^<]*<\/title>/, `<title>${esc(page.title)}</title>`)
  html = swap(html, /<meta\s+name="description"[^>]*>/, `<meta name="description" content="${esc(page.description)}" />`)
  html = swap(html, /<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${esc(page.title)}" />`)
  html = swap(html, /<meta property="og:url"[^>]*>/, `<meta property="og:url" content="${url}" />`)
  // "<" is escaped so menu text can never close the script element.
  const jsonLd =
    page.graph &&
    `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': page.graph }).replace(/</g, '\\u003c')}</script>`
  html = swap(
    html,
    /<link rel="canonical"[^>]*>/,
    page.graph ? `<link rel="canonical" href="${url}" />\n    ${jsonLd}` : '',
  )
  return swap(
    html,
    /<div id="root"><\/div>/,
    `<div id="root"><div class="boot" aria-hidden="true"></div><main class="static">${page.html}${footerHtml}</main></div>`,
  )
}

export default function agentFiles() {
  let outDir
  let site

  return {
    name: 'agent-files',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir)
      site = loadEnv(config.mode, config.root, 'VITE_').VITE_SITE_URL.replace(/\/$/, '')
    },
    closeBundle() {
      const write = (name, content) => {
        const file = path.join(outDir, name)
        fs.mkdirSync(path.dirname(file), { recursive: true })
        fs.writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content))
      }
      const template = fs.readFileSync(path.join(outDir, 'index.html'), 'utf8')

      const pages = [
        homePage(site),
        ...MENUS.map((menu) => menuPage(menu, site)),
        ...MENUS.flatMap((menu) =>
          menu.categories.flatMap((c) => c.items.filter(hasDetailPage).map((item) => dishPage(item, menu, site))),
        ),
      ]
      for (const page of pages) {
        const name = page.route === '/' ? 'index' : page.route.slice(1)
        write(`${name}.html`, renderHtml(template, page, site))
        write(`${name}.md`, `${page.md}\n${footerMd}`)
      }

      write(
        '404.html',
        renderHtml(
          template,
          {
            route: '/',
            title: 'Page not found — SILK INN Malda',
            description: 'This page does not exist.',
            html: `<h1>Page not found</h1><p>This page may have moved. <a href="/">See all menus</a>.</p>`,
          },
          site,
        ),
      )

      write(
        'sitemap.xml',
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages
          .map((p) => `  <url><loc>${esc(site + p.route)}</loc></url>`)
          .join('\n')}\n</urlset>\n`,
      )

      const robots = path.join(outDir, 'robots.txt')
      fs.writeFileSync(robots, fs.readFileSync(robots, 'utf8').replaceAll('%VITE_SITE_URL%', site))

      const mdUrl = (route) => `${site}${route === '/' ? '/index' : route}.md`
      write(
        'llms.txt',
        `# ${HOTEL.name}, Malda: Digital Menu\n\n> ${summary}\n\nEvery page is also available as Markdown: add .md to its address, or send "Accept: text/markdown". Diets: ${Object.values(DIETS).map((d) => d.label).join(', ')} (Other means egg). In-room dining prices are before 5% GST.\n\n## Menus\n\n${MENUS.map((m) => `- [${CONFIGS[m.id].intro.title}](${mdUrl(m.route)}): ${CONFIGS[m.id].intro.description}`).join('\n')}\n\n## Data\n\n- [All menu items as JSON](${site}/menu.json): name, section, price, diet and page of every item\n- [Sitemap](${site}/sitemap.xml): every page, including one per dish\n- [MCP server card](${site}/.well-known/mcp/server-card.json): read-only menu search for AI agents\n\n## Hotel\n\n${contactLinks.map(([l, h]) => `- [${l}](${h})`).join('\n')}\n- Address: ${addressText}\n`,
      )

      write('menu.json', { currency: 'INR', hotel: { ...HOTEL, address: addressText }, items: toRecords(site) })
      write('mcp-tools.json', AGENT_TOOLS)
      write('.well-known/mcp/server-card.json', serverCard(site))

      this.info?.(`agent-files: ${pages.length} pages written`)
    },
  }
}

/**
 * MCP Server Card. The format is still a draft, so this carries the fields of
 * both SEP-1649 (serverInfo, transport) and its successor SEP-2127 (name, remotes).
 */
function serverCard(site) {
  const endpoint = `${site}/mcp`
  const title = 'Hotel Silk Inn Menu'
  return {
    $schema: 'https://static.modelcontextprotocol.io/schemas/mcp-server-card/v1.json',
    name: 'com.hotelsilkinn.menu/menu',
    title,
    version: '1.0.0',
    description: 'Read-only search over the restaurant, bar and in-room dining menus of Hotel Silk Inn, Malda.',
    websiteUrl: `${site}/`,
    protocolVersion: PROTOCOL_VERSION,
    serverInfo: { name: 'silk-inn-menu', title, version: '1.0.0' },
    transport: { type: 'streamable-http', endpoint },
    remotes: [{ type: 'streamable-http', url: endpoint }],
    capabilities: { tools: {} },
    authentication: { required: false, schemes: [] },
    tools: AGENT_TOOLS,
  }
}
