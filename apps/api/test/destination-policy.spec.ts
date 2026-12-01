import { contactDestination } from '../src/contact/destination-policy';
describe('private contact destination policy', () => {
  it('constructs only approved channel schemes without account PII', () => {
    expect(contactDestination('PHONE', '+12025550110', 'Tea context')).toBe(
      'tel:+12025550110',
    );
    expect(
      contactDestination('EMAIL', 'supplier@example.invalid', 'Tea context'),
    ).toBe('mailto:supplier@example.invalid');
    expect(
      contactDestination('EMAIL', 'supplier#record@example.invalid', ''),
    ).toBe('mailto:supplier%23record@example.invalid');
    expect(contactDestination('WHATSAPP', '+12025550110', 'Tea & leaf')).toBe(
      'https://wa.me/12025550110?text=Tea%20%26%20leaf',
    );
    expect(
      contactDestination(
        'WEBSITE',
        'https://supplier.example.invalid/catalog',
        '',
      ),
    ).toBe('https://supplier.example.invalid/catalog');
  });
  it.each([
    'javascript:alert(1)',
    'http://example.com',
    'https://user:secret@example.com',
    'https://127.0.0.1',
    'https://[::1]',
    'https://localhost',
    'https://foo.internal',
    'https://localhost.test',
    'https://example.com:444',
    'https://example.com/%0d%0aHeader:test',
    'https://example.com/\nfoo',
  ])('rejects unsafe websites: %s', (value) => {
    expect(() => contactDestination('WEBSITE', value, '')).toThrow();
  });
  it.each([
    'a@example.invalid?bcc=other@example.invalid',
    'a@example.invalid\r\nBcc:b@example.invalid',
    'mailto:a@example.invalid',
    '+91 1234567890',
    'https://wa.me/123',
  ])(
    'rejects destinations that inject protocol/header content: %s',
    (value) => {
      expect(() =>
        contactDestination(
          value.startsWith('+') || value.startsWith('https')
            ? 'PHONE'
            : 'EMAIL',
          value,
          '',
        ),
      ).toThrow();
    },
  );
});
