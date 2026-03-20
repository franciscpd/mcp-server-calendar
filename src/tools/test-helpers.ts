type ToolHandler = (params: Record<string, unknown>) => Promise<unknown>;

export function createMockServer() {
  const handlers = new Map<string, ToolHandler>();
  return {
    tool(name: string, _description: string, _schema: unknown, handler: ToolHandler) {
      handlers.set(name, handler);
    },
    call(name: string, params: Record<string, unknown> = {}) {
      const handler = handlers.get(name);
      if (!handler) throw new Error(`Tool "${name}" not registered`);
      return handler(params);
    },
    has(name: string) {
      return handlers.has(name);
    },
  };
}
