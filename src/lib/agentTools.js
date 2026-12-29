import { HOTEL } from '../data/site.js'
import { dishPath, hasDetailPage, MENUS } from './dishes.js'
import { categoryAnchor, itemDiets, normalise, priceRange } from './menu.js'

/**
 * Read-only menu tools for AI agents. Used in the browser (lib/webmcp.js) and,
 * through the generated mcp-tools.json, by the MCP server (public/mcp.php).
 * If a tool changes here, change what it does in mcp.php too.
 */
const MENU_IDS = MENUS.map((menu) => menu.id)
const MAX_RESULTS = 50

export const AGENT_TOOLS = [
  {
    name: 'search_menu',
    description:
      'Search the dishes and drinks of Hotel Silk Inn, Malda. Every word must match the name, description or section. Prices are in Indian rupees. Returns at most 50 items and the total found.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Words to look for, e.g. "paneer tikka". Leave empty to list everything.' },
        menu: { type: 'string', enum: MENU_IDS, description: 'Only this menu.' },
        diet: { type: 'string', enum: ['veg', 'nonveg', 'other'], description: 'Only food of this diet ("other" is egg).' },
        max_price: { type: 'number', description: 'Only items available at or below this price, in rupees.' },
      },
    },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'list_menu_sections',
    description: 'List the sections of each Hotel Silk Inn menu (restaurant, bar, rooms) with item counts and links.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'get_contact_details',
    description: 'Phone, email, address and links for Hotel Silk Inn, Malda. Orders and bookings are made with the staff.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
  },
]

/** Every menu item as a flat record (also written to menu.json at build time). */
export function toRecords(site) {
  return MENUS.flatMap((menu) =>
    menu.categories.flatMap((category) =>
      category.items.map((item) => {
        const food = hasDetailPage(item)
        const { min, max } = priceRange(item)
        const section = `${site}${menu.route}#${categoryAnchor(category.id)}`
        return {
          id: item.id,
          name: item.name,
          menu: menu.id,
          section: category.title,
          section_url: section,
          ...(item.description && { description: item.description }),
          ...(food && { diets: itemDiets(item) }),
          price_min: min,
          price_max: max,
          ...(item.options && { options: item.options.map(({ label, price }) => ({ label, price })) }),
          url: food ? site + dishPath(item.id) : section,
        }
      }),
    ),
  )
}

const HANDLERS = {
  search_menu(records, { query = '', menu, diet, max_price: maxPrice }) {
    const words = normalise(query).split(/\s+/).filter(Boolean)
    const found = records.filter((r) => {
      const text = normalise(`${r.name} ${r.description ?? ''} ${r.section}`)
      return (
        words.every((word) => text.includes(word)) &&
        (!menu || r.menu === menu) &&
        (!diet || r.diets?.includes(diet)) &&
        (maxPrice == null || r.price_min <= maxPrice)
      )
    })
    return { total: found.length, currency: 'INR', items: found.slice(0, MAX_RESULTS) }
  },

  list_menu_sections(records) {
    const sections = new Map()
    for (const { menu, section, section_url: url } of records) {
      const entry = sections.get(url) ?? { menu, section, url, items: 0 }
      entry.items += 1
      sections.set(url, entry)
    }
    return { sections: [...sections.values()] }
  },

  get_contact_details: () => HOTEL,
}

export function runAgentTool(name, args, site) {
  return HANDLERS[name](toRecords(site), args ?? {})
}
