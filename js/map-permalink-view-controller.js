import {toLonLat, fromLonLat, transformExtent} from 'ol/proj.js';

function toFiniteNumber(value) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
}

function createPersistedMapView(centerWgs84, zoom) {
    return {
        lon: Number(centerWgs84.lon.toFixed(6)),
        lat: Number(centerWgs84.lat.toFixed(6)),
        zoom,
    };
}

function saveMapView(storage, storageKey, mapView, onError) {
    try {
        storage.setItem(storageKey, JSON.stringify(mapView));
    } catch (error) {
        if (onError) {
            onError(error);
        }
    }
}

function loadMapView(storage, storageKey, onError) {
    try {
        const rawValue = storage.getItem(storageKey);
        if (!rawValue) {
            return null;
        }

        const parsed = JSON.parse(rawValue);
        const lon = toFiniteNumber(parsed.lon);
        const lat = toFiniteNumber(parsed.lat);
        const zoom = toFiniteNumber(parsed.zoom);

        if (lon === null || lat === null || zoom === null) {
            return null;
        }

        return { lon, lat, zoom };
    } catch (error) {
        if (onError) {
            onError(error);
        }
        return null;
    }
}

export function setupPermalinkAndViewState(options) {
    const {
        map,
        localStorageRef,
        mapViewStorageKey,
        onPersistError,
        onRestoreError,
        fallbackBoundsWgs84,
        hasViewInUrl,
    } = options;

    const view = map.getView();

    // Handle moveend event to persist view state to localStorage
    map.on('moveend', () => {
        const center = view.getCenter();
        const zoom = view.getZoom();

        if (!center || !Number.isFinite(zoom)) {
            return;
        }

        const centerWgs84 = toLonLat(center);
        const mapViewToSave = createPersistedMapView({lon: centerWgs84[0], lat: centerWgs84[1]}, zoom);
        saveMapView(localStorageRef, mapViewStorageKey, mapViewToSave, onPersistError);
    });

    // Keep explicit URL view as source of truth.
    if (hasViewInUrl) {
        return;
    }

    let restoredSavedView = false;

    // Restore from localStorage when URL has no explicit view params.
    const savedMapView = loadMapView(localStorageRef, mapViewStorageKey, onRestoreError);
    if (savedMapView) {
        view.setCenter(fromLonLat([savedMapView.lon, savedMapView.lat]));
        view.setZoom(savedMapView.zoom);
        restoredSavedView = true;
    }

    // Fall back to initial bounds if no saved view
    if (!restoredSavedView) {
        const extent = transformExtent(
            [
                fallbackBoundsWgs84.left,
                fallbackBoundsWgs84.bottom,
                fallbackBoundsWgs84.right,
                fallbackBoundsWgs84.top,
            ],
            'EPSG:4326',
            'EPSG:3857'
        );
        view.fit(extent, {
            maxZoom: 12,
            nearest: true,
        });
    }
}
