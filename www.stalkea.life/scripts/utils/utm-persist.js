(function() {
    var STORAGE_KEY = 'stalkea_utm_params';
    var INTERNAL_PARAMS = ['username', 'admin', 'dev', 'reset'];

    function getSaved() {
        try {
            return JSON.parse(sessionStorage.getItem(STORAGE_KEY)) || {};
        } catch (e) {
            return {};
        }
    }

    function save(params) {
        try {
            sessionStorage.setItem(STORAGE_KEY, JSON.stringify(params));
        } catch (e) {}
    }

    // Merge: saved params + current URL params (URL wins if conflict)
    var saved = getSaved();
    var current = new URLSearchParams(window.location.search);
    var merged = Object.assign({}, saved);

    current.forEach(function(value, key) {
        if (INTERNAL_PARAMS.indexOf(key) === -1) {
            merged[key] = value;
        }
    });

    save(merged);

    // Expose globally for checkout and other scripts
    window._stalkeaUTMs = merged;

    // Get stored params as URLSearchParams string (e.g. "?utm_source=story&utm_medium=ig")
    window.getStalkeaUTMString = function() {
        var params = new URLSearchParams();
        var stored = getSaved();
        Object.keys(stored).forEach(function(key) {
            params.set(key, stored[key]);
        });
        var str = params.toString();
        return str ? '?' + str : '';
    };

    // Append stored UTMs to a given URL
    window.appendStalkeaUTMs = function(url) {
        try {
            var urlObj = new URL(url, window.location.origin);
            var stored = getSaved();
            Object.keys(stored).forEach(function(key) {
                if (!urlObj.searchParams.has(key)) {
                    urlObj.searchParams.set(key, stored[key]);
                }
            });
            return urlObj.href;
        } catch (e) {
            return url;
        }
    };

    // Intercept all internal link clicks to carry UTMs
    document.addEventListener('click', function(e) {
        var link = e.target.closest('a');
        if (!link) return;

        var href = link.getAttribute('href');
        if (!href) return;

        // Skip external links, anchors, javascript:, mailto:, tel:
        if (
            href.startsWith('http') ||
            href.startsWith('#') ||
            href.startsWith('javascript') ||
            href.startsWith('mailto') ||
            href.startsWith('tel')
        )
            return;

        // Internal link — append stored UTMs
        var stored = getSaved();
        if (Object.keys(stored).length === 0) return;

        try {
            var urlObj = new URL(href, window.location.origin);
            Object.keys(stored).forEach(function(key) {
                if (!urlObj.searchParams.has(key)) {
                    urlObj.searchParams.set(key, stored[key]);
                }
            });
            link.setAttribute('href', urlObj.pathname + urlObj.search + urlObj.hash);
        } catch (e) {}
    });

    // Patch window.location.href assignments to include UTMs
    var originalDescriptor = Object.getOwnPropertyDescriptor(window, 'location');
    if (originalDescriptor) {
        try {
            var origHrefSet =
                Object.getOwnPropertyDescriptor(window.Location.prototype, 'href') || {};
            if (origHrefSet.set) {
                var originalSet = origHrefSet.set;
                Object.defineProperty(window.Location.prototype, 'href', {
                    get: origHrefSet.get,
                    set: function(val) {
                        if (
                            val &&
                            typeof val === 'string' &&
                            !val.startsWith('http') &&
                            !val.startsWith('#') &&
                            !val.startsWith('javascript')
                        ) {
                            val = window.appendStalkeaUTMs(val);
                            // Convert back to relative
                            try {
                                var u = new URL(val);
                                val = u.pathname + u.search + u.hash;
                            } catch (e) {}
                        }
                        originalSet.call(this, val);
                    },
                    configurable: true,
                });
            }
        } catch (e) {
            // Some browsers block this — UTMs still work via click interceptor
        }
    }
})();