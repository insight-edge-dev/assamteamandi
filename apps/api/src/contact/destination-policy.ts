import { isIP } from 'node:net';
import { ApiProblem } from '../common/api-problem';
import type { ContactKind } from '../generated/prisma/enums';
export function contactDestination(
  kind: ContactKind,
  value: string,
  context: string,
): string {
  const fail = (): never => {
    throw new ApiProblem(
      'CONTACT_UNAVAILABLE',
      'This supplier is not available for contact.',
      409,
    );
  };
  if (
    value !== value.trim() ||
    [...value].some(
      (char) => char.charCodeAt(0) <= 32 || char.charCodeAt(0) === 127,
    ) ||
    /%0[ad]/i.test(value)
  )
    return fail();
  if (kind === 'PHONE' || kind === 'WHATSAPP') {
    if (!/^\+[1-9]\d{1,14}$/.test(value)) return fail();
    return kind === 'PHONE'
      ? `tel:${value}`
      : `https://wa.me/${value.slice(1)}?text=${encodeURIComponent(context)}`;
  }
  if (kind === 'EMAIL') {
    if (
      value.length > 254 ||
      !/^[a-zA-Z0-9.!#$'*+/=_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9.-]*[a-zA-Z0-9])?\.[a-zA-Z]{2,}$/.test(
        value,
      )
    )
      return fail();
    const at = value.lastIndexOf('@');
    return `mailto:${encodeURIComponent(value.slice(0, at))}${value.slice(at)}`;
  }
  try {
    const url = new URL(value);
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.port ||
      url.hash ||
      isIP(url.hostname.replace(/^\[|\]$/g, '')) ||
      !url.hostname.includes('.') ||
      url.hostname.endsWith('.') ||
      /(^|\.)(localhost|local|internal|test)$/.test(url.hostname) ||
      url.hostname.endsWith('.localhost')
    )
      return fail();
    return url.href;
  } catch {
    return fail();
  }
}
