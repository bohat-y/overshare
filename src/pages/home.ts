import { mountBackdrops } from '../backdrop/engine';
import { SCENES } from '../backdrop/scenes';
import { currentLang, isLang, mountCode, setLang } from '../home/code-samples';
import { demoState, mountDemo, restoreDemo } from '../home/demo';
import { currentView, isView, mountInfra, setView } from '../home/infra';
import { mountLookup } from '../home/lookup';
import { mountPricing, pricingState, restorePricing } from '../home/pricing';
import { mountProduct } from '../home/product';
import { mountTrust } from '../home/trust';
import { $ } from '../lib/dom';
import { withHostState } from '../lib/host-state';
import { mountMarquee } from '../lib/marquee';
import { mountNav } from '../lib/nav';
import { mountScroll } from '../lib/scroll';
import { initTheme } from '../lib/theme';
import { mountToast } from '../lib/toast';

initTheme();
mountNav();
mountMarquee($('.ltrack'));
mountBackdrops(SCENES);
mountToast();
mountDemo();
mountProduct();
mountCode();
mountPricing();
mountTrust();
mountInfra();
mountLookup();

const save = () => ({ ...demoState(), ...pricingState(), view: currentView() as string, lang: currentLang() as string });
withHostState(save, (saved) => {
  restoreDemo(saved);
  restorePricing(saved);
  if (isLang(saved.lang)) setLang(saved.lang);
  setView(isView(saved.view) ? saved.view : 'inference');
});
mountScroll();

const jump = (): void => {
  const target = document.getElementById(location.hash.slice(1));
  if (location.hash && target) requestAnimationFrame(() => target.scrollIntoView());
};
addEventListener('hashchange', jump);
jump();

// The scan needs three.js, so fetch it once the visitor starts moving towards it.
const near = new IntersectionObserver(([e]) => {
  if (!e?.isIntersecting) return;
  near.disconnect();
  import('../home/aperture').then((m) => m.mountAperture()).catch((err: unknown) => console.error(err));
}, { rootMargin: '1200px' });
near.observe($('#aperture'));
