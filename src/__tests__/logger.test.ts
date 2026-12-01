import { logger, redactMeta, redactString } from '../lib/logger';

describe('logger & diagnostics redaction', () => {
  beforeEach(() => {
    logger.clear();
  });

  it('redacts JWTs, Bearer tokens, and inline secret key/value pairs from strings', () => {
    const sampleJwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyMSJ9.signaturePart123';
    const input = `Authorization: Bearer ${sampleJwt} password="mySecret123" token=abc123`;
    const redacted = redactString(input);

    expect(redacted).not.toContain(sampleJwt);
    expect(redacted).not.toContain('mySecret123');
    expect(redacted).not.toContain('abc123');
    expect(redacted).toContain('Bearer [REDACTED]');
    expect(redacted).toContain('[REDACTED]');
  });

  it('redacts sensitive object keys recursively and handles circular objects', () => {
    const nested: Record<string, unknown> = {
      username: 'luca',
      password: 'super-secret-password',
      accessToken: 'eyJaaaa.bbbb.cccc',
      recoveryCode: 'RC-1234-5678',
      betaKey: 'BETA-XYZ',
      details: {
        secretKey: 'TOTPSECRET',
        safeField: 'ok',
      },
    };
    nested.self = nested;

    const result = redactMeta(nested) as Record<string, unknown>;
    expect(result.username).toBe('luca');
    expect(result.password).toBe('[REDACTED]');
    expect(result.accessToken).toBe('[REDACTED]');
    expect(result.recoveryCode).toBe('[REDACTED]');
    expect(result.betaKey).toBe('[REDACTED]');
    expect((result.details as Record<string, unknown>).secretKey).toBe('[REDACTED]');
    expect((result.details as Record<string, unknown>).safeField).toBe('ok');
    expect(result.self).toBe('[Circular]');
  });

  it('enforces the 200-entry ring buffer cap', () => {
    for (let i = 0; i < 230; i++) {
      logger.info('test', `entry-${i}`);
    }
    const entries = logger.getEntries();
    expect(entries).toHaveLength(200);
    expect(entries[0].message).toBe('entry-30');
    expect(entries[199].message).toBe('entry-229');
  });

  it('formats redacted diagnostics with context and recent logs', () => {
    logger.warn('api', 'Request failed with Bearer secret-token-xyz');
    const output = logger.formatDiagnostics({
      language: 'en',
      theme: 'oled',
      token: 'should-be-redacted',
    });

    expect(output).toContain('DayQuest Diagnostics');
    expect(output).toContain('"language": "en"');
    expect(output).toContain('"theme": "oled"');
    expect(output).toContain('"token": "[REDACTED]"');
    expect(output).toContain('Bearer [REDACTED]');
    expect(output).not.toContain('secret-token-xyz');
    expect(output).not.toContain('should-be-redacted');
  });
});
