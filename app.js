// Application State
let currentMapEngine = 'leaflet'; // 'leaflet' or 'kakao'
let currentFilter = 'all'; // 'all', 'existing', 'added'
let leafletMap = null;
let leafletMarkers = {};
let leafletPolyline = null;

let kakaoMap = null;
let kakaoMarkers = {};
let kakaoPolyline = null;

let selectedCafeteriaId = null;
let isKeyLoaded = false;

// DOM Elements
const cafeteriaList = document.getElementById('cafeteriaList');
const cafeteriaCount = document.getElementById('cafeteriaCount');
const startName = document.getElementById('startName');
const routeCard = document.getElementById('routeCard');
const routeDestName = document.getElementById('routeDestName');
const routeTime = document.getElementById('routeTime');
const routeDistance = document.getElementById('routeDistance');
const routeMenu = document.getElementById('routeMenu');
const closeCardBtn = document.getElementById('closeCardBtn');

// Modal Elements
const settingsBtn = document.getElementById('settingsBtn');
const settingsModal = document.getElementById('settingsModal');
const closeModalBtn = document.getElementById('closeModalBtn');
const kakaoKeyInput = document.getElementById('kakaoKeyInput');
const saveKeyBtn = document.getElementById('saveKeyBtn');
const resetKeyBtn = document.getElementById('resetKeyBtn');
const mapStatus = document.getElementById('mapStatus');

// Initialize application on DOM content load
document.addEventListener('DOMContentLoaded', () => {
    // Initialize Lucide Icons
    if (typeof lucide !== 'undefined') {
        lucide.createIcons();
    }
    
    // Set Starting Point name
    startName.textContent = CAFETERIA_DATA.office.name;
    
    // Render list items
    renderCafeteriaList();
    
    // Check localStorage for Kakao API Key
    const savedKey = localStorage.getItem('kakao_maps_api_key');
    if (savedKey) {
        kakaoKeyInput.value = savedKey;
        loadKakaoMap(savedKey);
    } else {
        initLeafletMap();
    }
    
    // Add Event Listeners
    setupEventListeners();
});

// Render Cafeterias into Sidebar
function renderCafeteriaList() {
    cafeteriaList.innerHTML = '';
    
    // Filter cafeterias based on current segmented tab
    const filteredCafes = CAFETERIA_DATA.cafeterias.filter(c => {
        if (currentFilter === 'all') return true;
        return c.type === currentFilter;
    });
    
    cafeteriaCount.textContent = filteredCafes.length;
    
    filteredCafes.forEach(cafe => {
        const card = document.createElement('div');
        card.className = `cafeteria-item ${selectedCafeteriaId === cafe.id ? 'active' : ''}`;
        card.dataset.id = cafe.id;
        
        const typeBadge = cafe.type === 'existing' 
            ? '<span class="item-badge badge-type-existing">기존</span>' 
            : '<span class="item-badge badge-type-added">추가</span>';
        
        card.innerHTML = `
            <div class="item-header">
                <div>
                    <div class="item-title-wrapper">
                        <h4 class="item-title">${cafe.name}</h4>
                        <a href="https://search.naver.com/search.naver?query=${encodeURIComponent(cafe.name)}" target="_blank" class="item-search-btn" title="네이버 검색">
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="12" height="12" fill="currentColor" style="display:block;">
                                <path d="M16.2 3H21v18h-4.8l-8.4-12v12H3V3h4.8l8.4 12V3z"/>
                            </svg>
                        </a>
                    </div>
                    <span style="font-size:0.7rem; color:var(--text-muted); display:inline-block; margin-top:2px;">${cafe.category}</span>
                </div>
                <div class="item-metrics">
                    ${typeBadge}
                    <span class="item-badge badge-time">
                        <i data-lucide="navigation" style="width:9px;height:9px;"></i> ${cafe.time}
                    </span>
                </div>
            </div>
            <p class="item-desc">${cafe.address}</p>
            <div class="item-footer">
                <span class="item-hours">
                    <i data-lucide="clock" style="width:11px;height:11px;"></i> ${cafe.hours}
                </span>
                <span class="item-menu" title="${cafe.menu}">${cafe.menu}</span>
            </div>
        `;
        
        // Add card interaction listeners
        card.addEventListener('mouseenter', () => handleCafeteriaHover(cafe.id));
        card.addEventListener('mouseleave', () => handleCafeteriaLeave(cafe.id));
        card.addEventListener('click', () => handleCafeteriaClick(cafe.id));
        
        // Stop bubbling on inline search buttons so clicking them doesn't toggle map markers
        const searchBtn = card.querySelector('.item-search-btn');
        if (searchBtn) {
            searchBtn.addEventListener('click', (e) => {
                e.stopPropagation();
            });
        }
        
        cafeteriaList.appendChild(card);
    });
    
    // Re-create icons for dynamic elements
    if (typeof lucide !== 'undefined') {
        lucide.createIcons();
    }
}

// Setup Basic Event Listeners
function setupEventListeners() {
    // Settings modal interactions
    settingsBtn.addEventListener('click', () => {
        settingsModal.classList.add('active');
    });
    
    closeModalBtn.addEventListener('click', () => {
        settingsModal.classList.remove('active');
    });
    
    settingsModal.addEventListener('click', (e) => {
        if (e.target === settingsModal) {
            settingsModal.classList.remove('active');
        }
    });
    
    saveKeyBtn.addEventListener('click', () => {
        const key = kakaoKeyInput.value.trim();
        if (key) {
            localStorage.setItem('kakao_maps_api_key', key);
            settingsModal.classList.remove('active');
            location.reload(); // Reload to inject and bootstrap Kakao Maps script safely
        } else {
            alert('유효한 카카오 App Key를 입력해 주세요.');
        }
    });
    
    resetKeyBtn.addEventListener('click', () => {
        localStorage.removeItem('kakao_maps_api_key');
        kakaoKeyInput.value = '';
        settingsModal.classList.remove('active');
        location.reload();
    });
    
    closeCardBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        selectedCafeteriaId = null;
        clearActiveRoute();
        
        // Remove active state classes from cards
        document.querySelectorAll('.cafeteria-item').forEach(item => {
            item.classList.remove('active');
        });
    });

    // Segmented tab switching events
    const filterTabs = document.getElementById('filterTabs');
    if (filterTabs) {
        filterTabs.addEventListener('click', (e) => {
            const button = e.target.closest('.tab-btn');
            if (!button) return;
            
            // UI Toggle
            filterTabs.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
            button.classList.add('active');
            
            currentFilter = button.dataset.filter;
            
            // Clean routes if the current route target is filtered out
            if (selectedCafeteriaId) {
                const targetCafe = CAFETERIA_DATA.cafeterias.find(c => c.id === selectedCafeteriaId);
                if (targetCafe && currentFilter !== 'all' && targetCafe.type !== currentFilter) {
                    selectedCafeteriaId = null;
                    clearActiveRoute();
                }
            }
            
            renderCafeteriaList();
            filterMapMarkers();
        });
    }
}

// ----------------------------------------------------
// LEAFLET MAP ENGINE IMPLEMENTATION
// ----------------------------------------------------
function initLeafletMap() {
    currentMapEngine = 'leaflet';
    document.getElementById('leafletMap').classList.add('active');
    document.getElementById('kakaoMap').classList.remove('active');
    
    updateStatusText('기본 지도 엔진 (Leaflet) 활성화됨', true);
    
    const officeCoords = CAFETERIA_DATA.office.coords;
    
    // Create map centered on Cheonggyecheon starting point (Zoom level 17)
    leafletMap = L.map('leafletMap', {
        zoomControl: true,
        attributionControl: true
    }).setView(officeCoords, 17);
    
    // Load Dark Matter tiles for premium dark aesthetic matching our stylesheet
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
        subdomains: 'abcd',
        maxZoom: 20
    }).addTo(leafletMap);
    
    // Custom office/start icon
    const officeIcon = L.divIcon({
        className: 'custom-leaflet-marker',
        html: '<div class="custom-pin custom-pin-office"><i data-lucide="building-2" style="color:white;width:12px;height:12px;transform:rotate(45deg);"></i></div>',
        iconSize: [32, 32],
        iconAnchor: [16, 32]
    });
    
    L.marker(officeCoords, { icon: officeIcon })
        .addTo(leafletMap)
        .bindPopup(`<strong>${CAFETERIA_DATA.office.name}</strong><br>도보 출발지`)
        .openPopup();
        
    // Add cafeteria markers
    CAFETERIA_DATA.cafeterias.forEach(cafe => {
        const cafeIcon = L.divIcon({
            className: 'custom-leaflet-marker',
            html: `<div class="custom-pin" id="pin-${cafe.id}"></div>`,
            iconSize: [32, 32],
            iconAnchor: [16, 32]
        });
        
        const marker = L.marker(cafe.coords, { icon: cafeIcon })
            .addTo(leafletMap);
            
        // Premium Tooltip mapping
        const tooltipContent = `
            <div class="map-tooltip-title">${cafe.name}</div>
            <div class="map-tooltip-desc">
                <i data-lucide="navigation" style="width:9px;height:9px;"></i> 도보 ${cafe.time}
            </div>
        `;
        marker.bindTooltip(tooltipContent, {
            permanent: false,
            direction: 'top',
            className: 'custom-map-tooltip',
            offset: [0, -20]
        });
            
        // Map clicks and hovers to our logic
        marker.on('click', () => {
            handleCafeteriaClick(cafe.id);
        });
        marker.on('mouseover', () => {
            handleCafeteriaHover(cafe.id);
        });
        marker.on('mouseout', () => {
            handleCafeteriaLeave(cafe.id);
        });
        
        leafletMarkers[cafe.id] = marker;
    });
    
    // Refresh icons inside leaflets divIcon overlays
    if (typeof lucide !== 'undefined') {
        lucide.createIcons();
    }
    
    // Apply initial filter
    filterMapMarkers();
}

// ----------------------------------------------------
// KAKAO MAPS ENGINE IMPLEMENTATION (DYNAMIC LOADER)
// ----------------------------------------------------
function loadKakaoMap(apiKey) {
    updateStatusText('카카오 지도 엔진 로딩 중...', false);
    
    // Dynamically inject the Kakao Map API script tag
    const script = document.createElement('script');
    script.type = 'text/javascript';
    script.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${apiKey}&autoload=false`;
    
    script.onload = () => {
        kakao.maps.load(() => {
            try {
                initKakaoMap();
            } catch (err) {
                console.error("Kakao Map init failure:", err);
                updateStatusText('카카오 로드 실패: Leaflet으로 자동 백업', false);
                setTimeout(() => {
                    initLeafletMap();
                }, 1500);
            }
        });
    };
    
    script.onerror = () => {
        updateStatusText('스크립트 로드 에러: 기본 지도로 시작합니다', false);
        initLeafletMap();
    };
    
    document.head.appendChild(script);
}

function initKakaoMap() {
    currentMapEngine = 'kakao';
    document.getElementById('leafletMap').classList.remove('active');
    document.getElementById('kakaoMap').classList.add('active');
    
    updateStatusText('카카오 맵 서비스 활성화됨', true);
    
    const container = document.getElementById('kakaoMap');
    const officeCoords = CAFETERIA_DATA.office.coords;
    const kakaoCenter = new kakao.maps.LatLng(officeCoords[0], officeCoords[1]);
    
    const options = {
        center: kakaoCenter,
        level: 2 // Zoomed in closer (corresponds to Leaflet ~17)
    };
    
    kakaoMap = new kakao.maps.Map(container, options);
    
    // Add Office Marker via CustomOverlay (allows custom CSS styling)
    const officeContent = document.createElement('div');
    officeContent.className = 'custom-pin custom-pin-office';
    officeContent.innerHTML = '<i data-lucide="building" style="color:white;width:12px;height:12px;transform:rotate(45deg);position:absolute;top:6px;left:6px;"></i>';
    
    const officeOverlay = new kakao.maps.CustomOverlay({
        position: kakaoCenter,
        content: officeContent,
        yAnchor: 1.0
    });
    officeOverlay.setMap(kakaoMap);
    
    // Add Cafeteria Markers
    CAFETERIA_DATA.cafeterias.forEach(cafe => {
        const cafeLatLng = new kakao.maps.LatLng(cafe.coords[0], cafe.coords[1]);
        
        const cafeContent = document.createElement('div');
        cafeContent.className = 'custom-pin';
        cafeContent.id = `k-pin-${cafe.id}`;
        cafeContent.style.cursor = 'pointer';
        
        // Interaction handler directly on custom overlay element
        cafeContent.addEventListener('click', () => {
            handleCafeteriaClick(cafe.id);
        });
        cafeContent.addEventListener('mouseenter', () => {
            handleCafeteriaHover(cafe.id);
        });
        cafeContent.addEventListener('mouseleave', () => {
            handleCafeteriaLeave(cafe.id);
        });

        const overlay = new kakao.maps.CustomOverlay({
            position: cafeLatLng,
            content: cafeContent,
            yAnchor: 1.0
        });
        overlay.setMap(kakaoMap);

        // Tooltip Overlay for Kakao Maps
        const tooltipEl = document.createElement('div');
        tooltipEl.className = 'custom-kakao-tooltip-container';
        tooltipEl.innerHTML = `
            <div class="custom-kakao-tooltip">
                <span class="map-tooltip-title">${cafe.name}</span>
                <span class="map-tooltip-desc">도보 ${cafe.time}</span>
            </div>
        `;
        const tooltipOverlay = new kakao.maps.CustomOverlay({
            position: cafeLatLng,
            content: tooltipEl,
            yAnchor: 2.1,
            zIndex: 1001
        });
        
        kakaoMarkers[cafe.id] = {
            overlay: overlay,
            element: cafeContent,
            latLng: cafeLatLng,
            tooltipOverlay: tooltipOverlay
        };
    });
    
    if (typeof lucide !== 'undefined') {
        lucide.createIcons();
    }
}

// Status Display Helper
function updateStatusText(text, isActive) {
    const indicator = mapStatus.querySelector('.status-indicator');
    const statusText = mapStatus.querySelector('.status-text');
    
    statusText.textContent = text;
    if (isActive) {
        indicator.classList.add('active');
    } else {
        indicator.classList.remove('active');
    }
}

// ----------------------------------------------------
// UI INTERACTION HANDLERS (HOVER, LEAVE, CLICK)
// ----------------------------------------------------

function handleCafeteriaHover(id) {
    if (selectedCafeteriaId && selectedCafeteriaId !== id) return; // Keep clicked path frozen
    
    drawWalkingRoute(id);
    highlightMarker(id, true);
    showRouteCard(id);
    
    // Open Map Tooltip
    if (currentMapEngine === 'leaflet') {
        const marker = leafletMarkers[id];
        if (marker) marker.openTooltip();
    } else if (currentMapEngine === 'kakao') {
        const markerInfo = kakaoMarkers[id];
        if (markerInfo && markerInfo.tooltipOverlay) {
            markerInfo.tooltipOverlay.setMap(kakaoMap);
        }
    }
    
    // Highlight list card
    const card = document.querySelector(`.cafeteria-item[data-id="${id}"]`);
    if (card) card.classList.add('active');
}

function handleCafeteriaLeave(id) {
    if (selectedCafeteriaId) return; // Keep frozen if clicked
    
    clearActiveRoute();
    highlightMarker(id, false);
    
    // Close Map Tooltip
    if (currentMapEngine === 'leaflet') {
        const marker = leafletMarkers[id];
        if (marker) marker.closeTooltip();
    } else if (currentMapEngine === 'kakao') {
        const markerInfo = kakaoMarkers[id];
        if (markerInfo && markerInfo.tooltipOverlay) {
            markerInfo.tooltipOverlay.setMap(null);
        }
    }
    
    // Un-highlight list card
    const card = document.querySelector(`.cafeteria-item[data-id="${id}"]`);
    if (card) card.classList.remove('active');
}

function handleCafeteriaClick(id) {
    // Un-highlight other cards
    document.querySelectorAll('.cafeteria-item').forEach(item => {
        if (item.dataset.id !== id) item.classList.remove('active');
    });
    
    // Toggle lock or switch to new cafeteria
    if (selectedCafeteriaId === id) {
        selectedCafeteriaId = null;
        clearActiveRoute();
        highlightMarker(id, false);
        const card = document.querySelector(`.cafeteria-item[data-id="${id}"]`);
        if (card) card.classList.remove('active');
    } else {
        // Clean previous highlight if any
        if (selectedCafeteriaId) {
            highlightMarker(selectedCafeteriaId, false);
        }
        
        selectedCafeteriaId = id;
        drawWalkingRoute(id);
        highlightMarker(id, true);
        showRouteCard(id);
        
        const card = document.querySelector(`.cafeteria-item[data-id="${id}"]`);
        if (card) card.classList.add('active');
        
        // Pan map directly to center on cafeteria
        const cafe = CAFETERIA_DATA.cafeterias.find(c => c.id === id);
        if (currentMapEngine === 'leaflet' && leafletMap) {
            leafletMap.panTo(cafe.coords);
        } else if (currentMapEngine === 'kakao' && kakaoMap) {
            kakaoMap.panTo(kakaoMarkers[id].latLng);
        }
    }
}

// ----------------------------------------------------
// MAP ACTIONS (ROUTE DRAWING & MARKER ANIMATION)
// ----------------------------------------------------

function drawWalkingRoute(id) {
    const cafe = CAFETERIA_DATA.cafeterias.find(c => c.id === id);
    if (!cafe) return;
    
    if (currentMapEngine === 'leaflet' && leafletMap) {
        // Remove existing route
        if (leafletPolyline) {
            leafletMap.removeLayer(leafletPolyline);
        }
        
        // Create premium glowing line using double layer polylines
        leafletPolyline = L.featureGroup([
            // Outer glow line
            L.polyline(cafe.path, {
                color: '#a3e635', /* Lighter lime glow */
                weight: 8,
                opacity: 0.35,
                lineCap: 'round',
                lineJoin: 'round'
            }),
            // Core path line
            L.polyline(cafe.path, {
                color: '#84cc16', /* Solid lime line */
                weight: 4,
                opacity: 0.9,
                lineCap: 'round',
                lineJoin: 'round'
            })
        ]).addTo(leafletMap);
        
        // Fit map bounds slightly to show the start point and target cafeteria
        const bounds = L.latLngBounds([CAFETERIA_DATA.office.coords, cafe.coords]);
        leafletMap.fitBounds(bounds, { padding: [50, 50], maxZoom: 18 });
        
    } else if (currentMapEngine === 'kakao' && kakaoMap) {
        // Remove existing Kakao polyline
        if (kakaoPolyline) {
            kakaoPolyline.setMap(null);
        }
        
        // Map path array to Kakao LatLng array
        const kakaoPath = cafe.path.map(pt => new kakao.maps.LatLng(pt[0], pt[1]));
        
        // Draw polyline
        kakaoPolyline = new kakao.maps.Polyline({
            path: kakaoPath,
            strokeWeight: 5,
            strokeColor: '#84cc16', /* Lime green */
            strokeOpacity: 0.9,
            strokeStyle: 'solid'
        });
        kakaoPolyline.setMap(kakaoMap);
        
        // Bounds transition
        const bounds = new kakao.maps.LatLngBounds();
        bounds.extend(new kakao.maps.LatLng(CAFETERIA_DATA.office.coords[0], CAFETERIA_DATA.office.coords[1]));
        bounds.extend(kakaoMarkers[id].latLng);
        
        kakaoMap.setBounds(bounds, 80); // padding 80px
    }
}

function clearActiveRoute() {
    if (currentMapEngine === 'leaflet' && leafletMap && leafletPolyline) {
        leafletMap.removeLayer(leafletPolyline);
        leafletPolyline = null;
    } else if (currentMapEngine === 'kakao' && kakaoPolyline) {
        kakaoPolyline.setMap(null);
        kakaoPolyline = null;
    }
    
    // Hide info card
    routeCard.classList.remove('active');
}

function highlightMarker(id, enable) {
    if (currentMapEngine === 'leaflet') {
        const pinElement = document.getElementById(`pin-${id}`);
        if (pinElement) {
            if (enable) {
                pinElement.classList.add('pulse');
                pinElement.style.background = 'linear-gradient(135deg, #a3e635, #84cc16)'; // Lime highlight
            } else {
                pinElement.classList.remove('pulse');
                pinElement.style.background = ''; // Fallback to CSS default
            }
        }
    } else if (currentMapEngine === 'kakao') {
        const pinElement = document.getElementById(`k-pin-${id}`);
        if (pinElement) {
            if (enable) {
                pinElement.classList.add('pulse');
                pinElement.style.background = 'linear-gradient(135deg, #a3e635, #84cc16)'; // Lime highlight
            } else {
                pinElement.classList.remove('pulse');
                pinElement.style.background = '';
            }
        }
    }
}

// Route Card Popup Controller
function showRouteCard(id) {
    const cafe = CAFETERIA_DATA.cafeterias.find(c => c.id === id);
    if (!cafe) return;
    
    routeDestName.textContent = cafe.name;
    routeTime.textContent = cafe.time;
    routeDistance.textContent = cafe.distance;
    routeMenu.textContent = cafe.menu;
    
    // Dynamic Naver Map Search URL
    const naverLink = document.getElementById('routeNaverLink');
    if (naverLink) {
        naverLink.href = `https://map.naver.com/v5/search/${encodeURIComponent(cafe.name)}`;
    }
    
    routeCard.classList.add('active');
}

// ----------------------------------------------------
// MAP MARKER DYNAMIC FILTERING
// ----------------------------------------------------
function filterMapMarkers() {
    CAFETERIA_DATA.cafeterias.forEach(cafe => {
        const isVisible = currentFilter === 'all' || cafe.type === currentFilter;
        
        if (currentMapEngine === 'leaflet' && leafletMap) {
            const marker = leafletMarkers[cafe.id];
            if (marker) {
                if (isVisible) {
                    if (!leafletMap.hasLayer(marker)) {
                        marker.addTo(leafletMap);
                    }
                } else {
                    if (leafletMap.hasLayer(marker)) {
                        leafletMap.removeLayer(marker);
                    }
                }
            }
        } else if (currentMapEngine === 'kakao' && kakaoMap) {
            const markerInfo = kakaoMarkers[cafe.id];
            if (markerInfo && markerInfo.overlay) {
                if (isVisible) {
                    markerInfo.overlay.setMap(kakaoMap);
                } else {
                    markerInfo.overlay.setMap(null);
                }
            }
        }
    });
}
