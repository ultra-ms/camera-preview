'use strict';

const themeButtons = document.querySelectorAll('.theme-toggle');

themeButtons.forEach((button) => {
  button.addEventListener('click', () => {
    const light = !document.documentElement.hasAttribute('data-light-theme');

    for (const toggle of themeButtons) {
      toggle.ownerDocument.documentElement.toggleAttribute('data-light-theme', light);
      toggle.setAttribute('aria-pressed', String(light));
      toggle.title = light ? 'Use device theme' : 'Switch to light mode';
    }
  });
});
