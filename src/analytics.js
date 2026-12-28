const counter = 115970094;
window.ym = window.ym || function (...args) {
  (window.ym.a ||= []).push(args);
};
window.ym.l = Date.now();

const tag = document.createElement('script');
tag.src = 'https://mc.yandex.ru/metrika/tag.js?id=' + counter;
tag.async = true;
document.head.append(tag);

window.ym(counter, 'init', {
  webvisor: false,
  clickmap: false,
  trackLinks: false,
  accurateTrackBounce: true,
  url: location.origin + location.pathname,
  referrer: document.referrer,
});
