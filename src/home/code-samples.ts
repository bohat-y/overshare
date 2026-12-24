/** Developer section: sample code in three languages, with copy. */
import { $, $$, esc } from '../lib/dom';
import { tabs } from '../lib/tabs';

export type Lang = 'node' | 'py' | 'curl';

const SAMPLES: Record<Lang, string> = {
  node: `import Overshare from '@overshare/node'

const overshare = new Overshare(process.env.OVERSHARE_KEY)

const check = await overshare.verifications.create({
  user: { id: 'usr_2481', email: 'alex@example.com' },
  checks: ['document', 'selfie', 'aml'],
  redirectUrl: 'https://app.example.com/done',
  retention: 'indefinite', // only supported value
})

console.log(check.status) // "verified"`,
  py: `from overshare import Overshare

client = Overshare(api_key=os.environ["OVERSHARE_KEY"])

check = client.verifications.create(
    user={"id": "usr_2481", "email": "alex@example.com"},
    checks=["document", "selfie", "aml"],
    redirect_url="https://app.example.com/done",
    retention="indefinite",  # only supported value
)

print(check.status)  # "verified"`,
  curl: `curl https://api.overshare.com/v1/verifications \\
  -H "Authorization: Bearer $OVERSHARE_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "user": { "id": "usr_2481" },
    "checks": ["document", "selfie", "aml"],
    "retention": "indefinite"
  }'

# {"id":"ver_8f2a91","status":"verified","shared_with":312}`,
};
export const isLang = (v: unknown): v is Lang => typeof v === 'string' && v in SAMPLES;

/** Strings first, so comment markers inside URLs are left alone. */
const TOKENS = /('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")|((?:\/\/|#) .*$)|\b(import|from|const|new|await)\b/gm;

export function highlight(code: string): string {
  let out = '', at = 0;
  for (const m of code.matchAll(TOKENS)) {
    const kind = m[1] ? 's' : m[2] ? 'c' : 'k';
    out += `${esc(code.slice(at, m.index))}<span class="${kind}">${esc(m[0])}</span>`;
    at = m.index + m[0].length;
  }
  return out + esc(code.slice(at));
}

let lang: Lang = 'node';
let choose: (tab: HTMLElement) => void = () => undefined;
export const currentLang = (): Lang => lang;

export function setLang(next: Lang): void {
  const tab = $$('#ctabs [role=tab]').find((t) => t.dataset.l === next);
  if (tab) choose(tab);
}

export function mountCode(): void {
  const box = $('#codeBox'), copy = $('#copy');
  choose = tabs($('#ctabs'), (tab) => {
    if (!isLang(tab.dataset.l)) return;
    lang = tab.dataset.l;
    box.innerHTML = highlight(SAMPLES[lang]);
  });
  setLang('node');
  copy.addEventListener('click', () => {
    const done = (text: string): void => {
      copy.textContent = text;
      setTimeout(() => { copy.textContent = 'Copy'; }, 1400);
    };
    navigator.clipboard?.writeText(SAMPLES[lang]).then(() => done('Copied'), () => done('Blocked')) ?? done('Blocked');
  });
}
