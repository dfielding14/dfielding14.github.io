const media = location.protocol === 'file:' ? './media/' : 'https://multiphase-films.relay-8f9602a0.workers.dev/';
const galleryTitle = document.title.split(' · ')[0];
const $ = selector => document.querySelector(selector);
const video = $('video');
const timeline = $('#timeline');
const quality = $('#quality');
const palette = document.querySelectorAll('[data-color]');
const clock = seconds => Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
const poster = film => './posters/' + film.id + (film.file ? '' : '_' + color) + '.webp';

let current = 0;
let film = films[0];
let color = 'gold';
let group = 'All';
let preferLarge = false;
let animation;

function progress() {
  const t = video.currentTime;
  const elapsed = clock(t);
  if ($('#elapsed').textContent !== elapsed) $('#elapsed').textContent = elapsed;
  timeline.value = t;
  timeline.style.setProperty('--played', 100 * t / film.seconds + '%');
  timeline.setAttribute('aria-valuetext', elapsed + ' of ' + clock(film.seconds));
}

function playback() {
  cancelAnimationFrame(animation);
  $('#play').setAttribute('aria-label', video.paused ? 'Play' : 'Pause');
  function advance() {
    progress();
    if (!video.paused) animation = requestAnimationFrame(advance);
  }
  advance();
}

function play() {
  video.play().catch(error => {
    if (error.name !== 'AbortError' && error.name !== 'NotAllowedError') $('#error').hidden = false;
  });
}

function loadMovie(time, playing) {
  $('#error').hidden = true;
  video.src = $('#file').href;
  video.preload = 'auto';
  video.playbackRate = Number($('#speed').value);
  // Setting currentTime before metadata arrives sets the initial playback position.
  video.currentTime = time;
  if (playing) play();
}

function toggle() {
  if (!video.hasAttribute('src') || video.error) loadMovie(0, true);
  else if (video.paused) play();
  else video.pause();
}

function seek(time) {
  time = Math.min(film.seconds, Math.max(0, time));
  if (!video.hasAttribute('src')) loadMovie(time, false);
  else video.currentTime = time;
  progress();
}

function updateFile() {
  const large = preferLarge && film.large;
  const size = large ? film.large : film.size;
  quality.hidden = !film.large;
  quality.value = large ? 'large' : 'small';
  $('#spec').textContent = size.join(' × ') + ' · ' + film.fps + ' fps';
  $('#file').href = media + (film.file || film.id + '_' + color + (large ? '_large' : '') + '.mp4');
  video.poster = poster(film);
  if (video.hasAttribute('src')) loadMovie(video.currentTime, !video.paused);
}

function setLoop(value) {
  video.loop = value;
  $('#loop').setAttribute('aria-pressed', String(value));
}

function showFilm(index, autoplay = false) {
  current = index;
  film = films[index];
  video.pause();
  video.removeAttribute('src');
  video.preload = 'none';
  video.load();
  $('#error').hidden = true;
  $('#stage').className = film.size[0] === film.size[1] ? 'square' : film.size[1] === 720 ? 'wide' : '';
  $('#title').textContent = film.title;
  document.title = film.title + ' · ' + galleryTitle;
  $('#description').textContent = film.description;
  $('#counter').textContent = String(index + 1).padStart(2, '0') + ' / ' + films.length;
  $('#duration').textContent = clock(film.seconds);
  timeline.max = film.seconds;
  timeline.step = 'any';
  setLoop(film.loop);
  updateFile();
  playback();
  document.querySelectorAll('.card').forEach((card, n) => {
    if (n === index) card.setAttribute('aria-current', 'true');
    else card.removeAttribute('aria-current');
  });
  if (autoplay) loadMovie(0, true);
}

function choose(index, autoplay) {
  index = (index + films.length) % films.length;
  history.replaceState(null, '', '#' + films[index].id);
  showFilm(index, autoplay);
  window.scrollTo(0, 0);
}

function filterFilms(name) {
  group = name;
  $('#filters').querySelectorAll('button').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.group === group));
  });
  document.querySelectorAll('.card').forEach((card, i) => {
    card.hidden = group !== 'All' && (group === '4K' ? !films[i].large : films[i].group !== group);
  });
}

const groups = ['All', ...new Set(films.map(item => item.group))];
if (films.some(item => item.large)) groups.push('4K');
for (const name of groups) {
  const button = document.createElement('button');
  button.textContent = name === 'All' ? 'All ' + films.length : name;
  button.dataset.group = name;
  button.onclick = () => filterFilms(name);
  $('#filters').append(button);
}

films.forEach((item, index) => {
  const card = document.createElement('button');
  card.className = 'card';
  card.innerHTML = '<span class="still"><img alt="" loading="lazy"><time></time></span><span class="name"></span>';
  card.querySelector('img').src = poster(item);
  card.querySelector('time').textContent = clock(item.seconds);
  card.querySelector('.name').textContent = item.title;
  if (item.large) {
    const badge = document.createElement('small');
    badge.textContent = '4K';
    card.querySelector('.name').append(badge);
  }
  card.onclick = () => choose(index, true);
  $('#grid').append(card);
});

palette.forEach(button => {
  button.onclick = () => {
    if (color === button.dataset.color) return;
    color = button.dataset.color;
    palette.forEach(b => b.setAttribute('aria-pressed', String(b === button)));
    document.body.style.setProperty('--accent', 'var(--' + color + ')');
    updateFile();
    document.querySelectorAll('.card img').forEach((img, i) => img.src = poster(films[i]));
  };
});

$('#speed').onchange = event => video.playbackRate = Number(event.target.value);
quality.onchange = () => {
  preferLarge = quality.value === 'large';
  updateFile();
};
$('#previous').onclick = () => choose(current - 1, !video.paused);
$('#next').onclick = () => choose(current + 1, !video.paused);
$('#loop').onclick = () => setLoop(!video.loop);
$('#play').onclick = video.onclick = toggle;
$('#retry').onclick = () => loadMovie(video.currentTime, true);
video.onplay = video.onpause = playback;
video.onseeked = progress;
video.onerror = () => { if (video.hasAttribute('src')) $('#error').hidden = false; };
timeline.oninput = () => seek(Number(timeline.value));

function fullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else if ($('#screen').requestFullscreen) $('#screen').requestFullscreen();
  else if (video.webkitEnterFullscreen) video.webkitEnterFullscreen();
}
$('#fullscreen').onclick = fullscreen;
document.addEventListener('keydown', event => {
  if (event.altKey || event.metaKey || event.ctrlKey || event.target.matches('select')) return;
  if (event.key === ' ' && !event.target.matches('button, a')) toggle();
  else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    video.pause();
    const frame = Math.round(video.currentTime * film.fps);
    seek((frame + (event.key === 'ArrowLeft' ? -1 : 1)) / film.fps);
  } else if (event.key.toLowerCase() === 'f') fullscreen();
  else return;
  event.preventDefault();
});

function fromLink() {
  const index = films.findIndex(item => '#' + item.id === location.hash);
  if (index >= 0) {
    showFilm(index);
    window.scrollTo(0, 0);
  }
}
filterFilms('All');
showFilm(0);
fromLink();
window.addEventListener('hashchange', fromLink);
