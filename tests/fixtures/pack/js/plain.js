/* An ordinary script whose own text holds the words that end a script element. */
var ending = "</script><p id='broken'>this must never show</p>";
document.getElementById('plain').textContent = 'plain ran, ' + ending.length + ' characters kept';
