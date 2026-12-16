// The site's own code. It has a global $ of its own, and adds a line a little after the page has loaded.
window.$ = function () { return 'the site\'s own $'; };
setTimeout(function () {
  var spot = document.getElementById('late-spot');
  if (!spot) return;
  var p = document.createElement('p');
  p.id = 'late';
  p.textContent = 'In August we close at one on Saturdays.';
  spot.appendChild(p);
}, 1200);
