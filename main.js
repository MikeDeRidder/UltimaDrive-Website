import './styles.css';

const tabButtons = Array.from(document.querySelectorAll('[data-tab-target]'));
const tabPanels = Array.from(document.querySelectorAll('[data-tab-panel]'));

const raceElements = {
  canvas: document.getElementById('raceCanvas'),
  scoreEl: document.getElementById('score'),
  speedEl: document.getElementById('speed'),
  distanceEl: document.getElementById('distance'),
  nitroEl: document.getElementById('nitro'),
  bestEl: document.getElementById('best'),
  stateEl: document.getElementById('state'),
  statusEl: document.getElementById('gameStatus'),
  lapEl: document.getElementById('lap'),
  checkpointEl: document.getElementById('checkpoint'),
};

let race = null;
let raceLoader = null;
let currentTab = 'home';

async function getRace() {
  if (race) {
    return race;
  }

  if (!raceLoader) {
    raceLoader = import('./game/thirdPersonRace.js').then(({ ThirdPersonRace }) => {
      race = new ThirdPersonRace(raceElements);
      return race;
    });
  }

  return raceLoader;
}

async function setActiveTab(targetId) {
  currentTab = targetId;

  tabPanels.forEach((panel) => {
    panel.classList.toggle('is-active', panel.id === targetId);
  });

  tabButtons.forEach((button) => {
    button.classList.toggle('is-active', button.dataset.tabTarget === targetId);
  });

  if (targetId === 'demo') {
    const instance = await getRace();
    instance.renderOnce();
    return;
  }

  if (race) {
    race.pause();
  }
}

tabButtons.forEach((button) => {
  button.addEventListener('click', async () => {
    const targetId = button.dataset.tabTarget;
    if (!targetId) return;
    await setActiveTab(targetId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
});

const revealElements = Array.from(document.querySelectorAll('[data-reveal]'));
const revealObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
      }
    });
  },
  { threshold: 0.2 },
);

revealElements.forEach((element) => revealObserver.observe(element));

const startButton = document.getElementById('startGame');
const restartButton = document.getElementById('restartGame');

startButton?.addEventListener('click', async () => {
  await setActiveTab('demo');
  const instance = await getRace();
  instance.start();
});

restartButton?.addEventListener('click', async () => {
  await setActiveTab('demo');
  const instance = await getRace();
  instance.restart();
});

const keyMap = {
  arrowleft: 'left',
  a: 'left',
  arrowright: 'right',
  d: 'right',
  arrowup: 'accelerate',
  w: 'accelerate',
  arrowdown: 'brake',
  s: 'brake',
  shift: 'nitro',
};

window.addEventListener('keydown', async (event) => {
  const key = event.key.toLowerCase();
  const mapped = keyMap[key];
  if (!mapped || currentTab !== 'demo') return;

  const instance = await getRace();

  if (!instance.running) {
    instance.start();
  }

  if (key.startsWith('arrow')) {
    event.preventDefault();
  }

  instance.setInputState(mapped, true);
});

window.addEventListener('keyup', async (event) => {
  const mapped = keyMap[event.key.toLowerCase()];
  if (!mapped || currentTab !== 'demo') return;
  const instance = await getRace();
  instance.setInputState(mapped, false);
});

function bindTouchControl(id, inputName) {
  const button = document.getElementById(id);
  if (!button) return;

  const press = async (event) => {
    event.preventDefault();
    await setActiveTab('demo');
    const instance = await getRace();
    instance.setInputState(inputName, true);
  };

  const release = async (event) => {
    event.preventDefault();
    const instance = await getRace();
    instance.setInputState(inputName, false);
  };

  button.addEventListener('pointerdown', press);
  button.addEventListener('pointerup', release);
  button.addEventListener('pointercancel', release);
  button.addEventListener('pointerleave', release);
}

bindTouchControl('touchLeft', 'left');
bindTouchControl('touchRight', 'right');
bindTouchControl('touchAccel', 'accelerate');
bindTouchControl('touchBrake', 'brake');
bindTouchControl('touchNitro', 'nitro');

setActiveTab('home');
