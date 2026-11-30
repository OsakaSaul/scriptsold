// Loaded in the head, before the page is drawn. In video mode (?video=1) it hides the page until
// video-mode.js has replaced the names (it removes the class). Nothing else.
if (/[?&]video=1(&|$)/.test(window.location.search)) document.documentElement.classList.add('video-pending');
