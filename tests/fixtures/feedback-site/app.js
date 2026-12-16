// A page that swaps what it shows and changes its address without loading again, as a single-page app does.
(function () {
  var views = {
    '/app': ['This week at the library', 'Story time is on Tuesday at ten.'],
    '/app/events': ['Events this autumn', 'The book fair opens on the fourth of October.']
  };
  function show() {
    var v = views[location.pathname.replace(/\/$/, '')] || views['/app'], main = document.getElementById('view');
    main.textContent = '';
    var h = document.createElement('h1'), p = document.createElement('p');
    h.textContent = v[0]; p.textContent = v[1];
    main.appendChild(h); main.appendChild(p);
    document.title = v[0];
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest ? e.target.closest('a[data-go]') : null;
    if (!a) return;
    e.preventDefault();
    history.pushState({}, '', a.getAttribute('href'));
    show();
  });
  window.addEventListener('popstate', show);
  show();
})();
