import { clientNetwork, WindowCounter } from '../src/common/client-throttle';
import { registrationOpen } from '../src/auth/auth.config';

describe('client network key', () => {
  it('keeps IPv4 addresses apart and unwraps mapped ones', () => {
    expect(clientNetwork('203.0.113.7')).toBe('203.0.113.7');
    expect(clientNetwork('203.0.113.8')).not.toBe(clientNetwork('203.0.113.7'));
    expect(clientNetwork('::ffff:203.0.113.7')).toBe('203.0.113.7');
  });
  it('groups one IPv6 subscriber line and separates neighbours', () => {
    const line = clientNetwork('2401:4900:1c2b:aaaa:1:2:3:4');
    expect(line).toBe('2401:4900:1c2b:aaaa::/64');
    expect(clientNetwork('2401:4900:1c2b:aaaa::9')).toBe(line);
    expect(clientNetwork('2401:4900:1c2b:aaab::9')).not.toBe(line);
    expect(clientNetwork('2001:db8::1')).toBe('2001:db8:0:0::/64');
    expect(clientNetwork('::1')).toBe('0:0:0:0::/64');
  });
});

describe('window counter', () => {
  it('limits per key, gives back released hits and reopens afterwards', () => {
    const counter = new WindowCounter(2, 1000);
    const first = counter.take('a', 0);
    expect(counter.take('a', 1)).not.toBeNull();
    expect(counter.take('a', 2)).toBeNull();
    expect(counter.take('b', 2)).not.toBeNull();
    first!();
    first!();
    expect(counter.take('a', 3)).not.toBeNull();
    expect(counter.take('a', 4)).toBeNull();
    expect(counter.take('a', 1000)).not.toBeNull();
  });
  it('a release from an old window cannot refund a new one', () => {
    const counter = new WindowCounter(1, 1000);
    const old = counter.take('a', 0);
    expect(counter.take('a', 1000)).not.toBeNull();
    old!();
    expect(counter.take('a', 1001)).toBeNull();
  });
  it('never holds more keys than allowed', () => {
    const counter = new WindowCounter(1, 1000, 3);
    for (const key of ['a', 'b', 'c', 'd', 'e']) counter.take(key, 0);
    expect((Reflect.get(counter, 'windows') as Map<string, unknown>).size).toBe(
      3,
    );
  });
});

describe('registration switch', () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });
  it.each([
    [undefined, 'production', false],
    [undefined, 'test', true],
    ['open', 'production', true],
    ['closed', 'test', false],
  ])('mode %s in %s', (mode, stage, open) => {
    process.env.DEPLOYMENT_ENV = stage;
    if (mode) process.env.REGISTRATION_MODE = mode;
    else delete process.env.REGISTRATION_MODE;
    expect(registrationOpen()).toBe(open);
  });
});
