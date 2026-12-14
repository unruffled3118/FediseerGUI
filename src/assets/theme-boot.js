// Paint the stored theme before Angular boots, otherwise the first frame is the wrong one.
//
// This is a file rather than an inline script because the container's nginx.conf sends
// `script-src 'self'`, which blocks inline scripts. Moving it here keeps the policy
// strict and keeps the no-flash behaviour.
(function () {
  try {
    var theme = localStorage.getItem('theme');
    if (theme !== 'dark' && theme !== 'light') {
      theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    document.documentElement.setAttribute('data-bs-theme', theme);
  } catch (error) {
    // A blocked localStorage leaves the light default from the html tag in place.
  }
})();
