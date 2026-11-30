import { parseOraclePoolConfig, DEFAULT_POOL_CONFIG } from './pool-config';

describe('parseOraclePoolConfig', () => {
  it('returns defaults when env is empty', () => {
    expect(parseOraclePoolConfig({} as NodeJS.ProcessEnv)).toEqual(DEFAULT_POOL_CONFIG);
  });

  it('parses valid overrides', () => {
    const cfg = parseOraclePoolConfig({
      ORACLE_POOL_MIN: '2',
      ORACLE_POOL_MAX: '20',
      ORACLE_POOL_INCREMENT: '2',
      ORACLE_POOL_TIMEOUT: '120',
      ORACLE_POOL_PING_INTERVAL: '30',
    } as NodeJS.ProcessEnv);
    expect(cfg).toMatchObject({
      poolMin: 2, poolMax: 20, poolIncrement: 2,
      poolTimeout: 120, poolPingInterval: 30,
    });
  });

  it('rejects non-integer values', () => {
    expect(() => parseOraclePoolConfig({ ORACLE_POOL_MAX: 'abc' } as NodeJS.ProcessEnv)).toThrow(/ORACLE_POOL_MAX/);
    expect(() => parseOraclePoolConfig({ ORACLE_POOL_MAX: '10.5' } as NodeJS.ProcessEnv)).toThrow(/ORACLE_POOL_MAX/);
  });

  it('rejects negative values', () => {
    expect(() => parseOraclePoolConfig({ ORACLE_POOL_MIN: '-1' } as NodeJS.ProcessEnv)).toThrow(/ORACLE_POOL_MIN/);
  });

  it('rejects poolMax below poolMin', () => {
    expect(() =>
      parseOraclePoolConfig({ ORACLE_POOL_MIN: '10', ORACLE_POOL_MAX: '5' } as NodeJS.ProcessEnv),
    ).toThrow(/poolMax|ORACLE_POOL_MAX/i);
  });

  it('rejects poolMax above safety ceiling', () => {
    expect(() =>
      parseOraclePoolConfig({ ORACLE_POOL_MAX: '500' } as NodeJS.ProcessEnv),
    ).toThrow(/ceiling/i);
  });

  it('honors a custom ceiling', () => {
    const cfg = parseOraclePoolConfig({
      ORACLE_POOL_MAX: '40',
      ORACLE_POOL_MAX_CEILING: '40',
    } as NodeJS.ProcessEnv);
    expect(cfg.poolMax).toBe(40);
    expect(() =>
      parseOraclePoolConfig({ ORACLE_POOL_MAX: '41', ORACLE_POOL_MAX_CEILING: '40' } as NodeJS.ProcessEnv),
    ).toThrow(/ceiling/i);
  });

  it('rejects zero increment', () => {
    expect(() =>
      parseOraclePoolConfig({ ORACLE_POOL_INCREMENT: '0' } as NodeJS.ProcessEnv),
    ).toThrow(/ORACLE_POOL_INCREMENT/);
  });

  it('rejects invalid statistics flag', () => {
    expect(() =>
      parseOraclePoolConfig({ ORACLE_POOL_STATISTICS: 'maybe' } as NodeJS.ProcessEnv),
    ).toThrow(/ORACLE_POOL_STATISTICS/);
  });
});
