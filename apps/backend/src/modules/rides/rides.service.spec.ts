import { RidesService } from './rides.service';
import { OracleService } from '../../database/oracle.service';

describe('RidesService.estimateFare', () => {
  const svc = new RidesService({} as OracleService);

  it('computes a positive fare for a real Dhaka trip', () => {
    const est = svc.estimateFare(23.8103, 90.4125, 23.7461, 90.3742);
    expect(est.distanceKm).toBeGreaterThan(3);
    expect(est.distanceKm).toBeLessThan(15);
    expect(est.estimatedMinutes).toBeGreaterThan(0);
    expect(est.estimatedFareBdt).toBeGreaterThan(50);
    // fare uses unrounded km/minutes internally; allow rounding slack
    const expected = 50 + est.distanceKm * 18 + est.estimatedMinutes * 2;
    expect(Math.abs(est.estimatedFareBdt - expected)).toBeLessThan(1.5);
  });

  it('returns minimal fare for identical points', () => {
    const est = svc.estimateFare(23.8, 90.4, 23.8, 90.4);
    expect(est.distanceKm).toBe(0);
    expect(est.estimatedFareBdt).toBe(50);
  });

  it('fare increases with distance', () => {
    const near = svc.estimateFare(23.8, 90.4, 23.81, 90.41);
    const far = svc.estimateFare(23.8, 90.4, 23.9, 90.5);
    expect(far.estimatedFareBdt).toBeGreaterThan(near.estimatedFareBdt);
  });
});
