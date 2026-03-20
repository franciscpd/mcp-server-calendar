import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

describe('logger', () => {
  let stderrSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.resetModules();
    stderrSpy = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  });

  afterEach(() => {
    stderrSpy.mockRestore();
    vi.unstubAllEnvs();
  });

  it('writes info messages to stderr', async () => {
    const { logger } = await import('./logger.js');
    logger.info('test message');
    expect(stderrSpy).toHaveBeenCalledOnce();
    const output = stderrSpy.mock.calls[0][0] as string;
    expect(output).toContain('[calendar-mcp]');
    expect(output).toContain('INFO');
    expect(output).toContain('test message');
    expect(output).toMatch(/\d{4}-\d{2}-\d{2}T/); // ISO timestamp
    expect(output).toMatch(/\n$/);
  });

  it('suppresses debug messages at default info level', async () => {
    const { logger } = await import('./logger.js');
    logger.debug('hidden message');
    expect(stderrSpy).not.toHaveBeenCalled();
  });

  it('writes error messages at any level', async () => {
    vi.stubEnv('LOG_LEVEL', 'error');
    const { logger } = await import('./logger.js');
    logger.error('error msg');
    expect(stderrSpy).toHaveBeenCalledOnce();
    logger.info('hidden');
    expect(stderrSpy).toHaveBeenCalledOnce(); // still 1
  });

  it('respects LOG_LEVEL=debug', async () => {
    vi.stubEnv('LOG_LEVEL', 'debug');
    const { logger } = await import('./logger.js');
    logger.debug('visible');
    expect(stderrSpy).toHaveBeenCalledOnce();
  });
});
