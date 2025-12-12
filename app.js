// -----------------------
const startIcon = L.icon({
    iconUrl: 'https://cdn-icons-png.flaticon.com/512/684/684908.png',
    iconSize: [32, 32],
    iconAnchor: [16, 32],
    popupAnchor: [0, -32]
});
// ГЛОБАЛЬНЫЕ ПЕРЕМЕННЫЕ
// -----------------------
let map;
let currentRoute = null;
let currentPolylines = [];
let routeMarkers = [];
let watchId = null;
let nextPoiIndex = 0;
let routers = [];

// Утилита
function $(id) { return document.getElementById(id); }

// -----------------------
// ИНИЦИАЛИЗАЦИЯ
// -----------------------
async function init() {
  const welcome = $('welcome');
  const mapScreen = $('map-screen');
  const btnStart = $('btn-start');
  const menuToggle = $('menu-toggle');
  const sideMenu = $('side-menu');
  const routesList = $('routes-list');
  const btnSelect = $('btn-select-route');
  const btnCancel = $('btn-cancel-route');
  const distanceEl = $('distance');
  const modal = $('details-modal');
    panelSelect.addEventListener('click', () => {
        hideRoutePanel();
        startTracking();
    });

    panelCancel.addEventListener('click', () => {
        hideRoutePanel();
        clearRoute();

        // автоматически раскрываем боковую штору
        const sideMenu = $('side-menu');
        sideMenu.classList.remove('hidden');
        setTimeout(() => sideMenu.classList.add('visible'), 10);
    });

    const modalClose = $('details-close');
    if (modalClose) {
        modalClose.addEventListener('click', () => {
            modal.classList.remove('visible');
            setTimeout(() => modal.classList.add('hidden'), 200);
        });
    }

    if (modal) {
        modal.addEventListener('click', e => {
            if (e.target === modal) {
                modal.classList.remove('visible');
                setTimeout(() => modal.classList.add('hidden'), 200);
            }
        });
    }


  // --- Тема ---
// восстановление темы
  applyTheme(localStorage.getItem('theme') || 'dark');

// кнопки темы
  const themeWelcomeBtn = $('toggle-theme-welcome');
  const themeMainBtn = $('toggle-theme-main');
  if (themeWelcomeBtn) themeWelcomeBtn.addEventListener('click', toggleTheme);
  if (themeMainBtn) themeMainBtn.addEventListener('click', toggleTheme);

  // Обеспечим правильную позицию кнопки в header — если кнопки нет в DOM, создадим и вставим её
  if (!themeMainBtn) {
    const btn = document.createElement('button');
    btn.id = 'toggle-theme-main';
    btn.className = 'theme-btn small';
    btn.textContent = '◑';
    document.querySelector('.topbar > div')?.replaceWith(btn) || document.querySelector('.topbar').appendChild(btn);
    btn.addEventListener('click', toggleTheme);
  }


  // КНОПКА "Начать"
  btnStart.addEventListener('click', () => {
    welcome.classList.add('hidden');
    mapScreen.classList.remove('hidden');
    initMap();
  });

  // Открытие/закрытие меню
    menuToggle.addEventListener('click', () => {
        const sideMenu = $('side-menu');

        if (sideMenu.classList.contains('visible')) {
            // закрываем
            sideMenu.classList.remove('visible');
            setTimeout(() => sideMenu.classList.add('hidden'), 350);
        } else {
            // открываем
            sideMenu.classList.remove('hidden');
            setTimeout(() => sideMenu.classList.add('visible'), 10);
        }
    });


  // Выбор маршрута
  btnSelect.addEventListener('click', () => {
    if (!currentRoute) return;
    startTracking();
    btnSelect.classList.add('hidden');
    btnCancel.classList.remove('hidden');
    distanceEl.classList.remove('hidden');
  });

  btnCancel.addEventListener('click', () => {
    stopTracking();
    clearRoute();
    btnCancel.classList.add('hidden');
    btnSelect.classList.remove('hidden');
    distanceEl.classList.add('hidden');
  });

  // ---- ЗАГРУЗКА routers.json ----
  try {
    const res = await fetch('routers.json');
    routers = await res.json();

    // --- Категории маршрутов ---
    const categories = {
      "Писатели": ["По следам Пушкина"],
      "Художники": ["Айвазовский"],
      "Учёные": ["Ломоносов"]
    };

    routesList.innerHTML = "";

    // Создаём выпадающие категории
    Object.keys(categories).forEach(catName => {
      const catBlock = document.createElement("div");
      catBlock.className = "category-block";

      // Заголовок категории
      const header = document.createElement("div");
      header.className = "category-header";
      header.textContent = catName;

      // Список маршрутов внутри
      const innerList = document.createElement("div");
      innerList.className = "category-inner hidden";

      categories[catName].forEach(routeTitle => {
        const route = routers.find(r => r.title === routeTitle);
        if (!route) return;

        const routeItem = document.createElement("div");
        routeItem.className = "route-item";
        routeItem.textContent = route.title;

        routeItem.addEventListener("click", () => {
          renderRoute(route);
          sideMenu.classList.add("hidden");
        });

        innerList.appendChild(routeItem);
      });

      // Клик по категории → открыть/закрыть
      header.addEventListener("click", () => {
        innerList.classList.toggle("hidden");
      });

      catBlock.appendChild(header);
      catBlock.appendChild(innerList);
      routesList.appendChild(catBlock);
    });




  } catch (e) {
    routesList.textContent = 'Ошибка загрузки JSON';
    console.error(e);
  }
}

// -----------------------
// СОЗДАНИЕ МАРКЕРА
// -----------------------
function createMarker(lat, lng, completed = false) {
  const icon = L.divIcon({
    className: 'custom-marker',
    html: `
            <div style="
                width:14px;
                height:14px;
                border-radius:50%;
                background:${completed ? '#777' : '#4f46e5'};
                border:2px solid white;
            "></div>`
  });

  return L.marker([lat, lng], { icon });
}

// -----------------------
// ПРОГРЕСС
// -----------------------
function showProgressContainer() {
  const cont = $('progress-container');
  if (!cont) return;
  cont.classList.remove('hidden');
  cont.classList.add('visible');
}

function hideProgressContainer() {
  const cont = $('progress-container');
  if (!cont) return;
  cont.classList.remove('visible');
  cont.classList.add('hidden');
  const bar = $('progress-bar');
  if (bar) bar.style.width = '0%';
}

function updateProgress() {
  if (!currentRoute) return;

  const total = currentRoute.points ? currentRoute.points.length : 0;
  const done = currentRoute.points ? currentRoute.points.filter(p => p.completed).length : 0;
  const percent = total === 0 ? 0 : (done / total) * 100;

  const bar = $('progress-bar');
  if (bar) bar.style.width = percent + '%';

  // Показать контейнер прогресса корректно
  showProgressContainer();
}

// -----------------------
// ПОПАП ТОЧКИ
// -----------------------
function createPopupHtml(point) {
    return `
    <div class="popup-card" style="font-size:14px;">
      <b>${point.name}</b><br><br>
      <div style="display:flex; gap:8px; align-items:center;">
        ${!point.completed
        ? `<button class="btn-complete" data-lat="${point.lat}" data-lng="${point.lng}" style="
                padding:6px 10px;
                background:#4f46e5;
                border:0;
                border-radius:6px;
                color:white;
                cursor:pointer;">
              Пройдено
            </button>`
        : `<span style="color:#7f7f7f;">Точка пройдена ✔</span>`}
        <button class="btn-details" style="
            padding:6px 10px;
            background:transparent;
            border:1px solid #4f46e5;
            border-radius:6px;
            color:#4f46e5;
            cursor:pointer;
            margin-left:auto;">
          Подробнее
        </button>
      </div>
    </div>
  `;
}


function openDetailsModal(point) {
    const modal = document.getElementById("details-modal");
    const body = document.getElementById("details-body");

    const desc = point.description ? point.description : "Описание пока не добавлено.";

    body.innerHTML = `
        <h2>${point.name}</h2>

        ${point.image ? `<img src="${point.image}" class="details-image">` : ""}

        <p>${desc}</p>
    `;

    modal.classList.remove("hidden");
    setTimeout(() => modal.classList.add("visible"), 10);
}


// -----------------------
// ИНИЦИАЛИЗАЦИЯ КАРТЫ
// -----------------------
function initMap() {
  if (map) return;

  map = L.map('map', { zoomControl: false })
      .setView([59.9311, 30.3609], 13);

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png')
      .addTo(map);
}

// -----------------------
// ОТРИСОВКА МАРШРУТА
// -----------------------
function renderRoute(route) {
    clearRoute();
    currentRoute = route;

    const bounds = [];

    // -----------------------------
    // 1. Рисуем линии маршрута
    // -----------------------------
    if (route.pathSegments) {
        route.pathSegments.forEach(seg => {
            const latlngs = seg.points.map(p => [p[0], p[1]]);

            const line = L.polyline(latlngs, {
                color: "#4f46e5",
                weight: 5
            }).addTo(map);

            currentPolylines.push(line);
            latlngs.forEach(p => bounds.push(p));
        });
    }

    // -----------------------------
    // 2. Рисуем точки маршрута
    // -----------------------------
    if (route.points) {
        route.points.forEach((pt, idx) => {
            if (pt.completed === undefined) pt.completed = false;

            // --- 2.1 Выбор иконки ---
            const marker = (idx === 0)
                ? L.marker([pt.lat, pt.lng], {
                    icon: L.icon({
                        iconUrl: "https://cdn-icons-png.flaticon.com/512/684/684908.png",
                        iconSize: [42, 42],
                        iconAnchor: [21, 42],
                        popupAnchor: [0, -40]
                    })
                })
                : L.marker([pt.lat, pt.lng], {
                    icon: createMarker(pt.lat, pt.lng, pt.completed).options.icon
                });

            marker.addTo(map);
            routeMarkers.push(marker);
            bounds.push([pt.lat, pt.lng]);

            // --- 2.2 Привязываем popup ---
            marker.bindPopup(createPopupHtml(pt));

            // --- 2.3 Единый обработчик popup ---
            marker.on("popupopen", (e) => {
                const popup = e.popup.getElement();

                // Кнопка "Пройдено"
                const btnComplete = popup.querySelector(".btn-complete");
                if (btnComplete && !pt.completed) {
                    btnComplete.addEventListener("click", () => {
                        pt.completed = true;

                        // Обновляем иконку
                        const updatedIcon = createMarker(pt.lat, pt.lng, true).options.icon;
                        marker.setIcon(updatedIcon);

                        updateProgress();

                        // Обновляем popup
                        marker.setPopupContent(createPopupHtml(pt));
                        marker.closePopup();
                    }, { once: true });
                }

                // Кнопка "Подробнее"
                const btnDetails = popup.querySelector(".btn-details");
                if (btnDetails) {
                    btnDetails.addEventListener("click", () => {
                        openDetailsModal(pt);
                    }, { once: true });
                }
            });
        });
    }

    // -----------------------------
    // 3. Fit bounds
    // -----------------------------
    if (bounds.length > 0) {
        map.fitBounds(bounds, { padding: [50, 50] });
    }

// Показываем панель маршрута
    showRoutePanel(route);

// Обновляем прогресс (если нужно)
    updateProgress();

    $("btn-select-route").classList.remove("hidden");
}
function showRoutePanel(route) {
    panelTitle.textContent = route.title;
    panelDesc.textContent = route.description || "Описание пока не добавлено :(";

    routePanel.classList.remove('hidden');
    setTimeout(() => routePanel.classList.add('visible'), 10);
}
function hideRoutePanel() {
    routePanel.classList.remove('visible');
    setTimeout(() => routePanel.classList.add('hidden'), 300);
}
// -----------------------
// ОЧИСТКА МАРШРУТА
// -----------------------
function clearRoute() {
  currentPolylines.forEach(l => map.removeLayer(l));
  routeMarkers.forEach(m => map.removeLayer(m));

  currentPolylines = [];
  routeMarkers = [];

  // Скрываем прогресс корректно
  hideProgressContainer();

  currentRoute = null;
  nextPoiIndex = 0;
}

// -----------------------
// ОТСЛЕЖИВАНИЕ ПОЗИЦИИ
// -----------------------
function startTracking() {
  console.log("tracking...");
}

function stopTracking() {
  if (watchId !== null) {
    navigator.geolocation.clearWatch(watchId);
    watchId = null;
  }
}
// -----------------------
// ТЕМА
// -----------------------
function applyTheme(theme) {
  if (theme === 'light') {
    document.documentElement.classList.add('light');
  } else {
    document.documentElement.classList.remove('light');
  }
  localStorage.setItem('theme', theme);
}
function animateThemeSwitch() {
  document.documentElement.style.transition = "background-color .32s ease, color .32s ease, filter .28s ease";
  document.documentElement.style.filter = "brightness(.78)";
  setTimeout(() => {
    document.documentElement.style.filter = "brightness(1)";
  }, 120);
}
function toggleTheme() {
  const current = localStorage.getItem('theme') || 'dark';
  const next = current === 'dark' ? 'light' : 'dark';
  animateThemeSwitch();
  applyTheme(next);
}
const routePanel = $('route-panel');
const panelTitle = $('route-panel-title');
const panelDesc = $('route-panel-desc');
const panelSelect = $('panel-select');
const panelCancel = $('panel-cancel');


// -----------------------
window.addEventListener('load', init);
