/* Loaded with defer from the <head>: it must run only after the whole page has been read, or #late is not there yet. */
var closing = "</script><p id='broken'>this must never show</p>";
document.getElementById('late').textContent = 'late ran, ' + closing.length + ' characters kept';
