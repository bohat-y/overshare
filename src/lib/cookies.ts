/** Session cookies, readable in the developer tools. They can be blocked, so a copy is kept for this page view. */
const memory = new Map<string, string>();

export function readCookie(name: string): string | null {
  try {
    const hit = document.cookie.split('; ').find((c) => c.startsWith(`${name}=`));
    if (hit) return hit.slice(name.length + 1);
    if (navigator.cookieEnabled) return null;
  } catch {
    /* blocked */
  }
  return memory.get(name) ?? null;
}

/** Values must be plain: letters, digits and `_ . / -`. */
export function writeCookie(name: string, value: string): void {
  memory.set(name, value);
  try {
    document.cookie = `${name}=${value}; path=/; samesite=lax`;
  } catch {
    /* blocked */
  }
}

export function clearCookie(name: string): void {
  memory.delete(name);
  try {
    document.cookie = `${name}=; path=/; max-age=0; samesite=lax`;
  } catch {
    /* blocked */
  }
}

/** Calls back when a cookie may have been edited by hand. Not every browser reports it, so coming back to the page counts too. */
export function onCookieEdit(fn: () => void): void {
  (window as { cookieStore?: EventTarget }).cookieStore?.addEventListener('change', fn);
  addEventListener('focus', fn);
}
