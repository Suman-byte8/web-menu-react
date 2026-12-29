import { AGENT_TOOLS, runAgentTool } from './agentTools.js'

/**
 * Offers the menu tools to AI agents built into the browser (WebMCP). The API
 * is a draft: older builds have navigator.modelContext, the current text has
 * window.toolManager, which nests the description and schemas.
 */
export function registerWebMcpTools() {
  const { origin } = window.location
  const report = (error) => console.warn('WebMCP: tool not registered', error)

  for (const tool of AGENT_TOOLS) {
    const run = async (args) => runAgentTool(tool.name, args, origin)

    try {
      if (window.toolManager) {
        const { name, description, inputSchema } = tool
        const registered = window.toolManager.registerTool({
          name,
          naturalLanguageProperties: {
            description,
            inputSchema,
            outputSchema: { type: 'object' },
            annotations: { effectHint: 'none' },
          },
          execute: run,
        })
        registered?.catch?.(report)
      } else {
        const registered = navigator.modelContext.registerTool({
          ...tool,
          execute: async (args) => ({ content: [{ type: 'text', text: JSON.stringify(await run(args)) }] }),
        })
        registered?.catch?.(report)
      }
    } catch (error) {
      report(error)
    }
  }
}
