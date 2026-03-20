import { describe, it, expect } from 'vitest';
import { toolError, categorizeError, safeToolHandler, ErrorCategory } from './errors.js';

describe('toolError', () => {
  it('returns isError with text content', () => {
    const result = toolError('something broke');
    expect(result).toEqual({
      isError: true,
      content: [{ type: 'text', text: 'something broke' }],
    });
  });
});

describe('categorizeError', () => {
  it('maps 401 to AUTH', () => {
    const error = Object.assign(new Error('Unauthorized'), {
      response: { status: 401 },
    });
    expect(categorizeError(error)).toBe(ErrorCategory.AUTH);
  });

  it('maps 403 to FORBIDDEN', () => {
    const error = Object.assign(new Error('Forbidden'), {
      response: { status: 403 },
    });
    expect(categorizeError(error)).toBe(ErrorCategory.FORBIDDEN);
  });

  it('maps 404 to NOT_FOUND', () => {
    const error = Object.assign(new Error('Not Found'), {
      response: { status: 404 },
    });
    expect(categorizeError(error)).toContain('not found');
  });

  it('maps 400 to BAD_REQUEST', () => {
    const error = Object.assign(new Error('Invalid date'), {
      response: { status: 400, data: { error: { message: 'Invalid date value' } } },
    });
    expect(categorizeError(error)).toContain('Bad request');
  });

  it('maps 429 to RATE_LIMIT', () => {
    const error = Object.assign(new Error('Too Many Requests'), {
      response: { status: 429 },
    });
    expect(categorizeError(error)).toBe(ErrorCategory.RATE_LIMIT);
  });

  it('maps ENOTFOUND to NETWORK', () => {
    const error = new Error('getaddrinfo ENOTFOUND googleapis.com');
    (error as any).code = 'ENOTFOUND';
    expect(categorizeError(error)).toBe(ErrorCategory.NETWORK);
  });

  it('maps ECONNREFUSED to NETWORK', () => {
    const error = new Error('connect ECONNREFUSED');
    (error as any).code = 'ECONNREFUSED';
    expect(categorizeError(error)).toBe(ErrorCategory.NETWORK);
  });

  it('sanitizes unknown errors (truncates to 200 chars)', () => {
    const longMessage = 'x'.repeat(300);
    const error = new Error(longMessage);
    const result = categorizeError(error);
    expect(result.length).toBeLessThanOrEqual(200);
  });

  it('strips env var patterns from unknown errors', () => {
    const error = new Error('Error with secret ya29.token-value-here in request');
    const result = categorizeError(error);
    expect(result).not.toContain('ya29.');
  });
});

describe('safeToolHandler', () => {
  it('returns the result on success', async () => {
    const result = await safeToolHandler(async () => ({
      content: [{ type: 'text' as const, text: 'ok' }],
    }));
    expect(result).toEqual({ content: [{ type: 'text', text: 'ok' }] });
  });

  it('catches errors and returns toolError', async () => {
    const result = await safeToolHandler(async () => {
      throw Object.assign(new Error('Forbidden'), {
        response: { status: 403 },
      });
    });
    expect(result).toHaveProperty('isError', true);
    expect((result as any).content[0].text).toBe(ErrorCategory.FORBIDDEN);
  });

  it('handles non-Error throws', async () => {
    const result = await safeToolHandler(async () => {
      throw 'string error';
    });
    expect(result).toHaveProperty('isError', true);
    expect((result as any).content[0].text).toBe('Unknown error');
  });
});
