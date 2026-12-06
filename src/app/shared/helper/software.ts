/**
 * PyLova speaks the Lemmy api and the Fediseer api routes it through the same code paths,
 * but an instance reports its own name. Every Lemmy specific instruction, link and endpoint
 * therefore applies to it unchanged.
 */
const LEMMY_FAMILY = ['lemmy', 'pylova'];

export function isLemmyFamily(software: string | null): boolean {
  if (software === null) {
    return false;
  }

  return LEMMY_FAMILY.includes(software.toLowerCase());
}
