import '../lib/fresh';
import { mountBackdrops } from '../backdrop/engine';
import { SCENES } from '../backdrop/scenes';
import { mountCode } from '../home/code-samples';
import { mountDemo } from '../home/demo';
import { mountInfra } from '../home/infra';
import { mountKeep } from '../home/keep';
import { mountLookup } from '../home/lookup';
import { mountPricing } from '../home/pricing';
import { mountProduct } from '../home/product';
import { mountTrust } from '../home/trust';
import { $ } from '../lib/dom';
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
mountKeep();
mountDemo();
mountProduct();
mountCode();
mountPricing();
mountTrust();
mountInfra();
mountLookup();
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
  import('../home/aperture').then((m) => m.mountAperture()).catch((err: unknown) => {
    console.error(err);
    $('#aperture').classList.add('flat'); // no 3D here, so do not hold the page for it
  });
}, { rootMargin: '1200px' });
near.observe($('#aperture'));
