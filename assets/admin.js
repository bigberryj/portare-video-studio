/**
 * Portare Video Studio — visual design editor (admin).
 *
 * Owned file: assets/admin.js. Nothing outside #pvs-admin is touched.
 *
 * Fixed interface (docs/plan.md):
 *   window.PVS_ADMIN = { restUrl:'/wp-json/pvs/v1/', nonce:'…', version:'…', defaults:{…} }
 *   window.PVS.render(root, config, media, { editing:true, viewport:'desktop'|'tablet'|'mobile' })
 *   window.PVS.apply(root, config, viewport)
 *
 * The renderer owns the subtree inside #pvs-preview; everything else here is
 * admin-owned chrome. No raw HTML is injected — dynamic strings are written
 * with textContent / value only.
 */
(function () {
	'use strict';

	var ADMIN = window.PVS_ADMIN || {};
	var PVS = window.PVS || null;
	var mount = document.getElementById('pvs-admin');
	if (!mount) { return; }

	/* ---------------------------------------------------------- vocabulary */

	var FRAME_BOUNDS = { width: [20, 100], ratio: [0.5, 3], x: [0, 100], y: [0, 100], zoom: [100, 250] };
	var DEFAULTS = {
		videoId: 0, posterId: 0, enabled: true,
		desktop: { width: 100, ratio: 1.777778, x: 50, y: 50, zoom: 100 },
		tablet: { override: false, width: 100, ratio: 1.777778, x: 50, y: 50, zoom: 100 },
		mobile: { override: false, width: 100, ratio: 1.777778, x: 50, y: 50, zoom: 100 },
		fit: 'cover', framing: true,
		mask: { enabled: false, shape: 'rounded', amount: 12 },
		effects: { enabled: false, brightness: 100, contrast: 100, saturation: 100, blur: 0, grayscale: 0 },
		tint: { enabled: false, color: '#000000', opacity: 35 },
		border: { enabled: false, color: '#c5a46a', width: 2, radius: 12 },
		shadow: { enabled: false, amount: 25 },
		text: {
			enabled: false, title: '', description: '', x: 10, y: 65, size: 32, color: '#ffffff',
			align: 'left', background: true, ctaEnabled: false, ctaLabel: 'Learn more', ctaUrl: ''
		},
		playback: { autoplay: false, loop: false, muted: true, controls: true, hover: false, pauseOffscreen: true }
	};
	var BOUNDS = {
		desktop: FRAME_BOUNDS, tablet: FRAME_BOUNDS, mobile: FRAME_BOUNDS,
		mask: { amount: [0, 50] },
		effects: { brightness: [0, 200], contrast: [0, 200], saturation: [0, 200], blur: [0, 15], grayscale: [0, 100] },
		tint: { opacity: [0, 100] }, border: { width: [0, 12], radius: [0, 100] },
		shadow: { amount: [0, 60] }, text: { x: [0, 100], y: [0, 100], size: [12, 80] }
	};
	var SHAPES = ['rectangle', 'rounded', 'circle', 'arch', 'slant', 'diamond', 'hexagon', 'blob'];
	var RATIOS = [
		{ value: 1.777778, label: '16:9' }, { value: 1.5, label: '3:2' }, { value: 1.333333, label: '4:3' },
		{ value: 1, label: '1:1' }, { value: 0.75, label: '3:4' }, { value: 0.5625, label: '9:16' },
		{ value: 2.333333, label: '21:9' }
	];
	var DEVICES = ['desktop', 'tablet', 'mobile'];

	/* ---------------------------------------------------------- helpers */

	var uid = 0;

	function h(tag, attrs, kids) {
		var node = document.createElement(tag), key, val;
		for (key in attrs || {}) {
			if (!Object.prototype.hasOwnProperty.call(attrs, key)) { continue; }
			val = attrs[key];
			if (key === 'text') { node.textContent = undefined === val || null === val ? '' : String(val); }
			else if (key === 'class') { node.className = val; }
			else if (val === true) { node.setAttribute(key, ''); }
			else if (false !== val && null !== val && undefined !== val) { node.setAttribute(key, String(val)); }
		}
		(kids || []).forEach(function (kid) {
			if (kid === null || kid === undefined || kid === false) { return; }
			node.appendChild(typeof kid === 'string' ? document.createTextNode(kid) : kid);
		});
		return node;
	}

	function btn(text, cls, onClick) {
		var node = h('button', { type: 'button', class: 'pvs-btn ' + (cls || ''), text: text });
		if (onClick) { node.addEventListener('click', onClick); }
		return node;
	}

	function clone(value) { return undefined === value ? undefined : JSON.parse(JSON.stringify(value)); }

	function canonical(value) {
		if (null === value || 'object' !== typeof value) { return JSON.stringify(value); }
		if (Object.prototype.toString.call(value) === '[object Array]') { return '[' + value.map(canonical).join(',') + ']'; }
		return '{' + Object.keys(value).sort().map(function (key) {
			return JSON.stringify(key) + ':' + canonical(value[key]);
		}).join(',') + '}';
	}

	function clamp(value, min, max) {
		var n = Number(value);
		return isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
	}

	function toInt(value) { var n = parseInt(value, 10); return isFinite(n) && n > 0 ? n : 0; }
	function toNum(value, fallback) { var n = Number(value); return isFinite(n) ? n : fallback; }
	function toBool(value) { return true === value || 1 === value || '1' === value || 'true' === value; }
	function isHex(value) { return /^#[0-9a-f]{6}$/i.test(String(value || '')); }
	function isPublished(status) { return 'publish' === status || 'published' === status; }

	function getPath(obj, path) {
		return String(path).split('.').reduce(function (acc, key) {
			return (null === acc || undefined === acc) ? undefined : acc[key];
		}, obj);
	}

	function setPath(obj, path, value) {
		var parts = String(path).split('.'), last = parts.pop();
		parts.reduce(function (acc, key) {
			if (!acc[key] || 'object' !== typeof acc[key]) { acc[key] = {}; }
			return acc[key];
		}, obj)[last] = value;
	}

	/** Mirrors PVS_Config::url(): http(s) or root-relative, never protocol-relative. */
	function safeUrl(value) {
		if ('string' !== typeof value) { return ''; }
		var url = value.trim();
		if (!url || url.length > 2048 || /[\x00-\x20\\]/.test(url)) { return ''; }
		if (/^\/(?!\/)/.test(url)) { return url; }
		if (!/^https?:\/\//i.test(url)) { return ''; }
		var host = url.replace(/^https?:\/\//i, '').split(/[/?#]/)[0];
		return host && !/@/.test(host) ? url : '';
	}

	function defaults() {
		var out = clone(DEFAULTS);
		var src = (ADMIN && 'object' === typeof ADMIN.defaults && ADMIN.defaults) ? ADMIN.defaults : {};
		Object.keys(out).forEach(function (key) {
			if (!Object.prototype.hasOwnProperty.call(src, key) || undefined === src[key]) { return; }
			if (out[key] && 'object' === typeof out[key] && src[key] && 'object' === typeof src[key]) {
				Object.keys(out[key]).forEach(function (sub) {
					if (undefined !== src[key][sub]) { out[key][sub] = src[key][sub]; }
				});
			} else { out[key] = src[key]; }
		});
		return out;
	}

	/** Bounded, allowlisted copy of a config — mirrors the PHP sanitiser. */
	function normalizeConfig(raw) {
		var out = defaults(), src = (raw && 'object' === typeof raw) ? raw : {};
		out.videoId = toInt(src.videoId);
		out.posterId = toInt(src.posterId);
		out.enabled = toBool(src.enabled);
		out.framing = toBool(src.framing);
		out.fit = 'contain' === src.fit ? 'contain' : 'cover';

		DEVICES.forEach(function (device) {
			var dev = src[device] || {};
			if ('override' in out[device]) { out[device].override = toBool(dev.override); }
			Object.keys(FRAME_BOUNDS).forEach(function (key) {
				var range = FRAME_BOUNDS[key];
				out[device][key] = clamp(toNum(dev[key], out[device][key]), range[0], range[1]);
			});
		});

		['mask', 'effects', 'tint', 'border', 'shadow', 'text'].forEach(function (section) {
			var sub = src[section] || {};
			out[section].enabled = toBool(sub.enabled);
			Object.keys(BOUNDS[section]).forEach(function (key) {
				var range = BOUNDS[section][key];
				out[section][key] = clamp(toNum(sub[key], out[section][key]), range[0], range[1]);
			});
		});

		out.mask.shape = SHAPES.indexOf((src.mask || {}).shape) > -1 ? src.mask.shape : out.mask.shape;
		out.tint.color = isHex((src.tint || {}).color) ? String(src.tint.color).toLowerCase() : out.tint.color;
		out.border.color = isHex((src.border || {}).color) ? String(src.border.color).toLowerCase() : out.border.color;

		var text = src.text || {};
		out.text.title = String(text.title || '').slice(0, 200);
		out.text.description = String(text.description || '').slice(0, 1000);
		out.text.ctaLabel = String(text.ctaLabel || '').slice(0, 80);
		out.text.ctaUrl = safeUrl(text.ctaUrl || '');
		out.text.align = ['left', 'center', 'right'].indexOf(text.align) > -1 ? text.align : out.text.align;
		out.text.color = isHex(text.color) ? String(text.color).toLowerCase() : out.text.color;
		out.text.background = toBool(text.background);
		out.text.ctaEnabled = toBool(text.ctaEnabled);

		var playback = src.playback || {};
		Object.keys(out.playback).forEach(function (key) { out.playback[key] = toBool(playback[key]); });
		return out;
	}

	function normalizeMedia(media) {
		var src = (media && 'object' === typeof media) ? media : {}, video = null, poster = null;
		if (src.video && 'object' === typeof src.video) {
			video = {
				id: toInt(src.video.id), url: String(src.video.url || ''),
				type: String(src.video.type || 'video'), title: String(src.video.title || '')
			};
		}
		if (src.poster && 'object' === typeof src.poster) {
			poster = { id: toInt(src.poster.id), url: String(src.poster.url || '') };
		}
		return { video: video, poster: poster };
	}

	/* ---------------------------------------------------------- state */

	var state = {
		designs: [], currentId: 0, title: '', status: 'draft', config: null,
		media: { video: null, poster: null }, shortcode: '', device: 'desktop',
		dirty: false, saving: false, savedSnapshot: ''
	};
	var refs = {}, bindings = [], drag = null, rafPending = false;

	function snapshot() {
		return canonical({ title: state.title, status: state.status, config: state.config });
	}

	function updateDirty() {
		state.dirty = snapshot() !== state.savedSnapshot;
		refs.dirty.hidden = !state.dirty;
		refs.save.disabled = state.saving;
		refs.save.textContent = state.saving ? 'Saving…' : (state.currentId ? 'Save changes' : 'Create design');
	}

	function setStatus(message, kind) {
		refs.message.textContent = message || '';
		refs.message.className = 'pvs-message' + (kind ? ' is-' + kind : '');
		refs.message.setAttribute('role', 'error' === kind ? 'alert' : 'status');
		refs.message.setAttribute('aria-live', 'error' === kind ? 'assertive' : 'polite');
	}

	/**
	 * The device whose frame values are actually rendered. A tablet or mobile
	 * without its own override falls back to the desktop settings, so editing
	 * "width" in tablet mode must edit desktop.width — not a value the
	 * renderer would ignore.
	 */
	function effectiveDevice() {
		if ('desktop' === state.device) { return 'desktop'; }
		return getPath(state.config, state.device + '.override') ? state.device : 'desktop';
	}

	/* ---------------------------------------------------------- REST */

	function apiUrl(path) {
		var base = String(ADMIN.restUrl || '/wp-json/pvs/v1/'), rel = String(path || '').replace(/^\/+/, '');
		// Plain permalinks: rest_url() already carries ?rest_route=/pvs/v1/.
		if (base.indexOf('?') > -1) {
			try {
				var url = new URL(base, window.location.href);
				var route = (url.searchParams.get('rest_route') || '/pvs/v1/').replace(/\/+$/, '');
				url.searchParams.set('rest_route', route + '/' + rel);
				return url.toString();
			} catch (e) { /* fall through to path concatenation */ }
		}
		return base.replace(/\/+$/, '') + '/' + rel;
	}

	function api(path, options) {
		options = options || {};
		var headers = { 'X-WP-Nonce': String(ADMIN.nonce || '') };
		var init = { method: options.method || 'GET', credentials: 'same-origin', headers: headers };
		if (undefined !== options.body) {
			headers['Content-Type'] = 'application/json';
			init.body = JSON.stringify(options.body);
		}
		return fetch(apiUrl(path), init).then(function (response) {
			return response.text().then(function (body) {
				var data = null;
				try { data = body ? JSON.parse(body) : null; } catch (e) { data = null; }
				if (!response.ok) { throw buildError(data, response.status); }
				return data;
			});
		});
	}

	function buildError(data, status) {
		var message = 'Request failed (HTTP ' + status + ').', details = '';
		if (data && 'object' === typeof data) {
			if ('string' === typeof data.message) { message = data.message; }
			else if ('string' === typeof data.error) { message = data.error; }
			if (data.data && data.data.params && 'object' === typeof data.data.params) {
				details = Object.keys(data.data.params).map(function (key) {
					var param = data.data.params[key];
					return key + ': ' + ((param && param.message) || 'invalid');
				}).join('; ');
			}
		}
		return new Error(details ? message + ' — ' + details : message);
	}

	/* ---------------------------------------------------------- control factory */

	/**
	 * One visual control. Spec keys:
	 *   t   type: toggle|range|color|text|segment|thumbs
	 *   p   config path; '@key' means effectiveDevice() + '.key'
	 *   l   label      o options      h hint      dep path that must be truthy
	 */
	function control(spec) {
		var row = h('div', { class: 'pvs-row' }), body = h('div', { class: 'pvs-row-body' });
		var id = 'pvs-c-' + (++uid), entries = [], label = spec.l || '';

		function path() {
			var p = spec.p;
			if ('function' === typeof p) { return p(); }
			// '@width' means effectiveDevice() + '.width'.
			return '@' === p.charAt(0) ? effectiveDevice() + '.' + p.slice(1) : p;
		}

		function write(value) {
			setPath(state.config, path(), value);
			onConfigChanged();
		}

		if ('toggle' === spec.t) {
			var box = h('input', { id: id, type: 'checkbox', class: 'pvs-switch-input' });
			body.appendChild(h('label', { class: 'pvs-switch', for: id }, [
				box,
				h('span', { class: 'pvs-switch-track', 'aria-hidden': 'true' }),
				h('span', { class: 'pvs-switch-text', text: label })
			]));
			box.addEventListener('change', function () { write(box.checked); });
			entries.push({ el: box, kind: 'check' });
		} else if ('range' === spec.t) {
			var range = h('input', { id: id, type: 'range', class: 'pvs-range', min: spec.min, max: spec.max, step: spec.st || 1 });
			var out = h('output', { class: 'pvs-range-value', for: id });
			body.appendChild(h('div', { class: 'pvs-range-wrap' }, [range, out]));
			range.addEventListener('input', function () { write(parseFloat(range.value)); });
			entries.push({ el: range, kind: 'range', out: out, unit: spec.u || '' });
		} else if ('color' === spec.t) {
			var color = h('input', { id: id, type: 'color', class: 'pvs-color' });
			var hex = h('span', { class: 'pvs-color-hex' });
			body.appendChild(h('div', { class: 'pvs-color-wrap' }, [color, hex]));
			color.addEventListener('input', function () { write(color.value.toLowerCase()); });
			entries.push({ el: color, kind: 'color', out: hex });
		} else if ('text' === spec.t) {
			var field = spec.m
				? h('textarea', { id: id, class: 'pvs-text pvs-textarea', rows: '3', maxlength: spec.max || 1000 })
				: h('input', { id: id, class: 'pvs-text', type: spec.it || 'text', maxlength: spec.max || 200 });
			if (spec.ph) { field.setAttribute('placeholder', spec.ph); }
			body.appendChild(field);
			field.addEventListener('input', function () { write(field.value); });
			entries.push({ el: field, kind: 'text', validate: spec.v });
		} else if ('segment' === spec.t) {
			var group = h('div', { class: 'pvs-segment', role: 'group', 'aria-label': label });
			spec.o.forEach(function (option) {
				var button = btn(option.label, 'pvs-segment-btn', function () { write(option.value); });
				button.setAttribute('aria-pressed', 'false');
				group.appendChild(button);
				entries.push({ el: button, kind: 'button', value: option.value });
			});
			body.appendChild(group);
		} else if ('thumbs' === spec.t) {
			var thumbs = h('div', { class: 'pvs-thumbs', role: 'group', 'aria-label': label });
			spec.o.forEach(function (option) {
				var button = h('button', { type: 'button', class: 'pvs-thumb', 'aria-pressed': 'false', title: option.label });
				var preview = h('span', { class: 'pvs-thumb-preview', 'aria-hidden': 'true' });
				if ('ratio' === option.kind) {
					preview.style.width = (option.value >= 1 ? 54 : Math.round(54 * option.value)) + 'px';
					preview.style.height = (option.value >= 1 ? Math.round(54 / option.value) : 54) + 'px';
				} else {
					preview.classList.add('pvs-shape-' + option.value);
				}
				button.appendChild(preview);
				button.appendChild(h('span', { class: 'pvs-thumb-label', text: option.label }));
				button.addEventListener('click', function () { write(option.value); });
				thumbs.appendChild(button);
				// Only numeric ratio thumbs compare numerically; shape names compare exactly.
				entries.push({ el: button, kind: 'button', value: option.value, tolerance: 'ratio' === option.kind });
			});
			body.appendChild(thumbs);
		}

		if ('toggle' === spec.t) {
			row.classList.add('is-toggle');
		} else if (label) {
			// A real <label for> so every control has an accessible name.
			row.appendChild(h('label', { class: 'pvs-row-label', for: id, text: label }));
		}
		row.appendChild(body);
		if (spec.h) { row.appendChild(h('p', { class: 'pvs-hint', text: spec.h })); }

		bindings.push({
			sync: function () {
				var current = getPath(state.config, path());
				var disabled = spec.dep ? !getPath(state.config, spec.dep) : false;
				entries.forEach(function (entry) {
					if ('check' === entry.kind) {
						entry.el.checked = !!current;
					} else if ('range' === entry.kind) {
						if (document.activeElement !== entry.el) { entry.el.value = toNum(current, spec.min); }
						entry.out.textContent = format(toNum(current, spec.min), entry.unit);
					} else if ('color' === entry.kind) {
						var hexValue = String(current || '#000000');
						if (document.activeElement !== entry.el) { entry.el.value = hexValue; }
						entry.out.textContent = hexValue.toUpperCase();
					} else if ('text' === entry.kind) {
						if (document.activeElement !== entry.el) {
							entry.el.value = undefined === current || null === current ? '' : String(current);
						}
						if (entry.validate) {
							var valid = entry.validate(entry.el.value);
							entry.el.classList.toggle('is-invalid', !valid);
							row.classList.toggle('is-invalid', !valid);
						}
					} else if ('button' === entry.kind) {
						var active = entry.tolerance
							? Math.abs(toNum(current, 0) - entry.value) < 0.0005
							: entry.value === current;
						entry.el.setAttribute('aria-pressed', active ? 'true' : 'false');
						entry.el.classList.toggle('is-active', active);
					}
					entry.el.disabled = disabled;
				});
				row.classList.toggle('is-disabled', disabled);
			}
		});

		return row;
	}

	function format(value, unit) { return (Math.round(value * 100) / 100) + (unit || ''); }

	function syncControls() { bindings.forEach(function (binding) { binding.sync(); }); }

	function panel(title, rows) {
		var section = h('section', { class: 'pvs-panel pvs-controls-panel' });
		section.appendChild(h('h3', { class: 'pvs-panel-title', text: title }));
		var body = h('div', { class: 'pvs-panel-body' });
		rows.forEach(function (row) { if (row) { body.appendChild(row); } });
		section.appendChild(body);
		return section;
	}

	/* ---------------------------------------------------------- control panels */

	function buildControlPanels() {
		refs.controls.appendChild(panel('Frame & layout', [
			control({
				t: 'thumbs', p: '@ratio', l: 'Aspect ratio',
				h: 'Applies to the device shown above; devices without an override use the desktop values.',
				o: RATIOS.map(function (r) { return { value: r.value, label: r.label, kind: 'ratio' }; })
			}),
			control({ t: 'range', p: '@ratio', l: 'Custom ratio', min: 0.5, max: 3, st: 0.01, u: ':1' }),
			control({ t: 'range', p: '@width', l: 'Frame width', min: 20, max: 100, st: 1, u: '%' }),
			control({ t: 'range', p: '@zoom', l: 'Zoom', min: 100, max: 250, st: 1, u: '%' }),
			control({ t: 'range', p: '@x', l: 'Focal point ↔', min: 0, max: 100, st: 1, u: '%', dep: 'framing' }),
			control({ t: 'range', p: '@y', l: 'Focal point ↕', min: 0, max: 100, st: 1, u: '%', dep: 'framing' }),
			control({
				t: 'segment', p: 'fit', l: 'Video fit',
				o: [{ value: 'cover', label: 'Cover' }, { value: 'contain', label: 'Contain' }]
			}),
			control({
				t: 'toggle', p: 'framing', l: 'Drag framing',
				h: 'Allows clicking or dragging the media to set the focal point.'
			})
		]));

		refs.controls.appendChild(panel('Device overrides', [
			control({ t: 'toggle', p: 'tablet.override', l: 'Tablet override', h: 'When off, the tablet uses the desktop settings.' }),
			control({ t: 'toggle', p: 'mobile.override', l: 'Mobile override', h: 'When off, the mobile uses the desktop settings.' })
		]));

		refs.controls.appendChild(panel('Mask', [
			control({ t: 'toggle', p: 'mask.enabled', l: 'Enable mask' }),
			control({
				t: 'thumbs', p: 'mask.shape', l: 'Shape', dep: 'mask.enabled',
				o: SHAPES.map(function (s) { return { value: s, label: s }; })
			}),
			control({ t: 'range', p: 'mask.amount', l: 'Mask amount', min: 0, max: 50, st: 1, u: '%', dep: 'mask.enabled' })
		]));

		refs.controls.appendChild(panel('Effects', [
			control({ t: 'toggle', p: 'effects.enabled', l: 'Enable effects' })
		].concat(['brightness', 'contrast', 'saturation'].map(function (key) {
			return control({
				t: 'range', p: 'effects.' + key, l: key.charAt(0).toUpperCase() + key.slice(1),
				min: 0, max: 200, st: 1, u: '%', dep: 'effects.enabled'
			});
		})).concat([
			control({ t: 'range', p: 'effects.blur', l: 'Blur', min: 0, max: 15, st: 0.5, u: 'px', dep: 'effects.enabled' }),
			control({ t: 'range', p: 'effects.grayscale', l: 'Grayscale', min: 0, max: 100, st: 1, u: '%', dep: 'effects.enabled' })
		])));

		refs.controls.appendChild(panel('Tint', [
			control({ t: 'toggle', p: 'tint.enabled', l: 'Enable tint' }),
			control({ t: 'color', p: 'tint.color', l: 'Tint colour', dep: 'tint.enabled' }),
			control({ t: 'range', p: 'tint.opacity', l: 'Tint opacity', min: 0, max: 100, st: 1, u: '%', dep: 'tint.enabled' })
		]));

		refs.controls.appendChild(panel('Border', [
			control({ t: 'toggle', p: 'border.enabled', l: 'Enable border' }),
			control({ t: 'color', p: 'border.color', l: 'Border colour', dep: 'border.enabled' }),
			control({ t: 'range', p: 'border.width', l: 'Border width', min: 0, max: 12, st: 1, u: 'px', dep: 'border.enabled' }),
			control({ t: 'range', p: 'border.radius', l: 'Border radius', min: 0, max: 100, st: 1, u: 'px', dep: 'border.enabled' })
		]));

		refs.controls.appendChild(panel('Shadow', [
			control({ t: 'toggle', p: 'shadow.enabled', l: 'Enable shadow' }),
			control({ t: 'range', p: 'shadow.amount', l: 'Shadow amount', min: 0, max: 60, st: 1, u: 'px', dep: 'shadow.enabled' })
		]));

		refs.nudgePad = buildNudgePad();

		refs.controls.appendChild(panel('Text & CTA', [
			control({ t: 'toggle', p: 'text.enabled', l: 'Enable text' }),
			control({ t: 'text', p: 'text.title', l: 'Heading', max: 200, ph: 'Optional heading', dep: 'text.enabled' }),
			control({ t: 'text', p: 'text.description', l: 'Supporting text', m: 1, max: 1000, ph: 'Optional supporting text', dep: 'text.enabled' }),
			control({ t: 'range', p: 'text.size', l: 'Text size', min: 12, max: 80, st: 1, u: 'px', dep: 'text.enabled' }),
			control({ t: 'color', p: 'text.color', l: 'Text colour', dep: 'text.enabled' }),
			control({
				t: 'segment', p: 'text.align', l: 'Alignment', dep: 'text.enabled',
				o: [{ value: 'left', label: 'Left' }, { value: 'center', label: 'Center' }, { value: 'right', label: 'Right' }]
			}),
			control({ t: 'toggle', p: 'text.background', l: 'Text background', dep: 'text.enabled' }),
			control({ t: 'toggle', p: 'text.ctaEnabled', l: 'Enable call to action', dep: 'text.enabled' }),
			control({ t: 'text', p: 'text.ctaLabel', l: 'CTA label', max: 80, ph: 'Learn more', dep: 'text.ctaEnabled' }),
			control({
				t: 'text', p: 'text.ctaUrl', l: 'CTA link', max: 2048, ph: 'https://… or /path/',
				h: 'http(s) or root-relative only.',
				v: function (value) { return !value || !!safeUrl(value); },
				dep: 'text.ctaEnabled'
			}),
			h('div', { class: 'pvs-row' }, [
				h('span', { class: 'pvs-row-label', text: 'Overlay position' }),
				h('div', { class: 'pvs-row-body' }, [
					refs.nudgePad,
					h('p', { class: 'pvs-hint', text: 'Drag the overlay in the preview, or focus the pad and use the arrow keys (Shift for 5%).' })
				])
			])
		]));

		refs.controls.appendChild(panel('Playback', [
			control({ t: 'toggle', p: 'playback.autoplay', l: 'Autoplay' }),
			control({ t: 'toggle', p: 'playback.loop', l: 'Loop' }),
			control({ t: 'toggle', p: 'playback.muted', l: 'Muted' }),
			control({ t: 'toggle', p: 'playback.controls', l: 'Show controls' }),
			control({ t: 'toggle', p: 'playback.hover', l: 'Play on hover' }),
			control({ t: 'toggle', p: 'playback.pauseOffscreen', l: 'Pause when off screen' })
		]));

		refs.controls.appendChild(panel('Publishing', [
			control({
				t: 'toggle', p: 'enabled', l: 'Show this design on the site',
				h: 'Turning this off hides the design for visitors; the preview stays visible.'
			})
		]));
	}

	function buildNudgePad() {
		var pad = h('div', {
			class: 'pvs-nudge-pad', tabindex: '0', role: 'application',
			'aria-label': 'Overlay position. Use the arrow keys to move the overlay.'
		});
		var keys = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
		var arrows = { Up: [0, -1], Down: [0, 1], Left: [-1, 0], Right: [1, 0] };
		var glyphs = { Up: '▲', Down: '▼', Left: '◀', Right: '▶' };

		pad.addEventListener('keydown', function (event) {
			var move = keys[event.key];
			if (!move) { return; }
			event.preventDefault();
			var step = event.shiftKey ? 5 : 1;
			nudgeText(move[0] * step, move[1] * step);
		});

		Object.keys(arrows).forEach(function (direction) {
			var button = btn(glyphs[direction], 'pvs-nudge-btn pvs-nudge-' + direction.toLowerCase(), function () {
				nudgeText(arrows[direction][0], arrows[direction][1]);
			});
			button.setAttribute('aria-label', 'Move overlay ' + direction.toLowerCase());
			pad.appendChild(button);
		});

		return pad;
	}

	function nudgeText(dx, dy) {
		if (!getPath(state.config, 'text.enabled')) {
			setStatus('Enable the text overlay before moving it.', 'warning');
			return;
		}
		state.config.text.x = clamp(state.config.text.x + dx, 0, 100);
		state.config.text.y = clamp(state.config.text.y + dy, 0, 100);
		onConfigChanged();
	}

	/* ---------------------------------------------------------- chrome */

	function build() {
		mount.classList.add('pvs-admin');
		mount.textContent = '';

		refs.name = h('input', { type: 'text', class: 'pvs-name-input', maxlength: '120', 'aria-label': 'Design name' });
		refs.statusSelect = h('select', { class: 'pvs-status-select', 'aria-label': 'Design status' }, [
			h('option', { value: 'draft', text: 'Draft' }),
			h('option', { value: 'publish', text: 'Published' })
		]);
		refs.dirty = h('span', { class: 'pvs-dirty', hidden: 'hidden', text: 'Unsaved changes' });
		refs.save = btn('Create design', 'pvs-btn-primary', saveDesign);
		refs.reload = btn('Reload', '', function () {
			state.currentId ? openDesign(state.currentId, true) : newDesign(true);
		});
		refs.message = h('p', { class: 'pvs-message', role: 'status', 'aria-live': 'polite' });

		refs.name.addEventListener('input', function () { state.title = refs.name.value; updateDirty(); });
		refs.statusSelect.addEventListener('change', function () { state.status = refs.statusSelect.value; updateDirty(); });

		var header = h('header', { class: 'pvs-header' }, [
			h('div', { class: 'pvs-header-main' }, [
				h('h1', { class: 'pvs-heading', text: 'Video Studio designs' }),
				h('p', { class: 'pvs-subheading', text: 'Compose a Media Library video design, then drop its shortcode into Brizy.' })
			]),
			h('div', { class: 'pvs-header-side' }, [refs.name, refs.statusSelect, refs.dirty, refs.reload, refs.save])
		]);

		/* Designs list */
		refs.designList = h('ul', { class: 'pvs-design-list' });
		refs.newBtn = btn('New design', 'pvs-btn-small', function () { newDesign(false); });
		refs.duplicateBtn = btn('Duplicate', 'pvs-btn-small', duplicateDesign);
		refs.refreshBtn = btn('Refresh list', 'pvs-btn-small', function () { refreshDesigns(); });

		var listPanel = h('section', { class: 'pvs-panel' }, [
			h('h2', { class: 'pvs-panel-title', text: 'Designs' }),
			h('div', { class: 'pvs-btn-row' }, [refs.newBtn, refs.duplicateBtn, refs.refreshBtn]),
			refs.designList
		]);

		/* Media */
		refs.videoName = h('span', { class: 'pvs-media-name', text: 'No video selected' });
		refs.posterName = h('span', { class: 'pvs-media-name', text: 'No poster selected' });
		refs.videoBtn = btn('Choose video', 'pvs-btn-small', function () { openMediaFrame('video', applyVideo); });
		refs.videoClear = btn('Clear', 'pvs-btn-small pvs-btn-quiet', function () {
			state.config.videoId = 0; state.media.video = null;
			onConfigChanged(); renderPreview(); setStatus('Video cleared.', 'info');
		});
		refs.posterBtn = btn('Choose poster', 'pvs-btn-small', function () { openMediaFrame('image', applyPoster); });
		refs.posterClear = btn('Clear', 'pvs-btn-small pvs-btn-quiet', function () {
			state.config.posterId = 0; state.media.poster = null;
			onConfigChanged(); renderPreview(); setStatus('Poster cleared.', 'info');
		});

		var mediaPanel = h('section', { class: 'pvs-panel' }, [
			h('h2', { class: 'pvs-panel-title', text: 'Media' }),
			h('div', { class: 'pvs-media-block' }, [
				h('span', { class: 'pvs-media-label', text: 'Video' }), refs.videoName,
				h('div', { class: 'pvs-btn-row' }, [refs.videoBtn, refs.videoClear])
			]),
			h('div', { class: 'pvs-media-block' }, [
				h('span', { class: 'pvs-media-label', text: 'Poster' }), refs.posterName,
				h('div', { class: 'pvs-btn-row' }, [refs.posterBtn, refs.posterClear])
			])
		]);

		/* Preview */
		refs.preview = h('div', { id: 'pvs-preview', class: 'pvs-preview' });
		refs.focal = h('div', { class: 'pvs-focal', 'aria-hidden': 'true' });
		refs.resize = h('button', {
			type: 'button', class: 'pvs-resize-handle', 'aria-label': 'Resize the video frame — drag or use the left and right arrow keys', title: 'Drag to resize (arrow keys also work)'
		});
		refs.previewWrap = h('div', { class: 'pvs-preview-wrap' }, [refs.preview, refs.focal, refs.resize]);
		refs.deviceHint = h('p', { class: 'pvs-hint' });
		refs.previewHint = h('p', {
			class: 'pvs-hint',
			text: 'Drag the handle on the right edge to resize the frame. Click or drag the media to set the focal point. Drag the overlay text to move it.'
		});
		refs.deviceTabs = h('div', { class: 'pvs-device-tabs', role: 'group', 'aria-label': 'Preview device' });
		refs.rerenderBtn = btn('Re-render', 'pvs-btn-small', renderPreview);

		DEVICES.forEach(function (device) {
			var tab = btn(device, 'pvs-device-tab', function () { setDevice(device); });
			tab.setAttribute('aria-pressed', 'false');
			refs.deviceTabs.appendChild(tab);
		});

		var previewPanel = h('section', { class: 'pvs-panel pvs-preview-panel' }, [
			h('div', { class: 'pvs-preview-head' }, [
				h('h2', { class: 'pvs-panel-title', text: 'Preview' }), refs.deviceTabs, refs.rerenderBtn
			]),
			refs.previewWrap, refs.deviceHint, refs.previewHint
		]);

		/* Shortcode */
		refs.shortcode = h('input', { type: 'text', class: 'pvs-shortcode-input', readonly: 'readonly', 'aria-label': 'Shortcode' });
		refs.copyBtn = btn('Copy shortcode', 'pvs-btn-small', copyShortcode);
		refs.selectBtn = btn('Select', 'pvs-btn-small pvs-btn-quiet', function () { refs.shortcode.focus(); refs.shortcode.select(); });

		var shortcodePanel = h('section', { class: 'pvs-panel' }, [
			h('h2', { class: 'pvs-panel-title', text: 'Shortcode' }),
			h('div', { class: 'pvs-shortcode-row' }, [refs.shortcode, refs.copyBtn, refs.selectBtn]),
			h('p', { class: 'pvs-hint', text: 'Only published designs render for visitors. Paste the shortcode into a Brizy shortcode block or a WordPress shortcode block.' })
		]);

		refs.controls = h('div', { class: 'pvs-control-panels' });
		buildControlPanels();

		mount.appendChild(header);
		mount.appendChild(h('div', { class: 'pvs-body' }, [
			h('aside', { class: 'pvs-sidebar' }, [listPanel, mediaPanel]),
			h('main', { class: 'pvs-main' }, [previewPanel, shortcodePanel, refs.controls])
		]));
		mount.appendChild(refs.message);

		wirePreviewGestures();
	}

	/* ---------------------------------------------------------- preview */

	function renderPreview() {
		if (!PVS || 'function' !== typeof PVS.render) {
			refs.preview.textContent = '';
			refs.preview.appendChild(h('p', { class: 'pvs-preview-missing', text: 'The preview renderer is not available.' }));
			return;
		}
		try {
			PVS.render(refs.preview, state.config, state.media, { editing: true, viewport: state.device });
		} catch (error) {
			refs.preview.textContent = '';
			refs.preview.appendChild(h('p', { class: 'pvs-preview-missing', text: 'Preview failed: ' + error.message }));
			return;
		}
		syncOverlay();
		updateHints();
	}

	function applyPreview() {
		if (!PVS || 'function' !== typeof PVS.apply) { renderPreview(); return; }
		try {
			PVS.apply(refs.preview, state.config, state.device);
		} catch (error) {
			renderPreview();
			return;
		}
		syncOverlay();
		updateHints();
	}

	function frameBox() {
		var frame = refs.preview.querySelector('.pvs-frame');
		return frame ? frame.getBoundingClientRect() : null;
	}

	function mediaBox() {
		var media = refs.preview.querySelector('.pvs-media');
		return media ? media.getBoundingClientRect() : null;
	}

	function syncOverlay() {
		var frame = frameBox();
		if (!frame) {
			refs.resize.hidden = true;
			refs.focal.hidden = true;
			return;
		}
		var wrapRect = refs.previewWrap.getBoundingClientRect();
		refs.resize.hidden = false;
		refs.resize.style.left = (frame.right - wrapRect.left) + 'px';
		refs.resize.style.top = (frame.top - wrapRect.top + frame.height / 2) + 'px';

		var host = mediaBox() || frame;
		var device = effectiveDevice();
		var x = toNum(getPath(state.config, device + '.x'), 50);
		var y = toNum(getPath(state.config, device + '.y'), 50);

		refs.focal.hidden = !getPath(state.config, 'framing');
		refs.focal.style.left = (host.left - wrapRect.left + host.width * x / 100) + 'px';
		refs.focal.style.top = (host.top - wrapRect.top + host.height * y / 100) + 'px';
	}

	function updateHints() {
		refs.deviceHint.textContent = state.device + ' preview — ' + (effectiveDevice() === state.device
			? 'using the ' + state.device + ' override.'
			: 'falling back to the desktop settings.');
		refs.previewWrap.setAttribute('data-device', state.device);
	}

	function setDevice(device) {
		if (DEVICES.indexOf(device) === -1) { return; }
		state.device = device;
		Array.prototype.forEach.call(refs.deviceTabs.querySelectorAll('.pvs-device-tab'), function (tab) {
			var active = tab.textContent === device;
			tab.setAttribute('aria-pressed', active ? 'true' : 'false');
			tab.classList.toggle('is-active', active);
		});
		syncControls();
		renderPreview();
	}

	/* ---------------------------------------------------------- gestures */

	function wirePreviewGestures() {
		refs.preview.addEventListener('pointerdown', onPreviewPointerDown);
		refs.resize.addEventListener('pointerdown', onResizePointerDown);
		refs.resize.addEventListener('keydown', function (event) {
			var step = event.shiftKey ? 10 : 2;
			if ('ArrowLeft' === event.key) { nudgeWidth(-step); }
			else if ('ArrowRight' === event.key) { nudgeWidth(step); }
			else { return; }
			event.preventDefault();
		});
		window.addEventListener('resize', syncOverlay);
	}

	function nudgeWidth(delta) {
		var device = effectiveDevice();
		var next = clamp(toNum(getPath(state.config, device + '.width'), 100) + delta, 20, 100);
		state.config[device].width = Math.round(next * 100) / 100;
		onConfigChanged();
	}

	function onPreviewPointerDown(event) {
		var target = event.target;
		if (!target || !target.closest) { return; }
		if (target.closest('.pvs-title, .pvs-description, .pvs-cta')) {
			startDrag(event, 'text');
		} else if (target.closest('.pvs-media') && getPath(state.config, 'framing')) {
			startDrag(event, 'focal');
		}
	}

	function onResizePointerDown(event) {
		event.preventDefault();
		event.stopPropagation();
		startDrag(event, 'resize');
	}

	function startDrag(event, mode) {
		var frame = frameBox();
		if (!frame) { return; }

		drag = {
			mode: mode, pointerId: event.pointerId,
			startX: event.clientX, startY: event.clientY,
			device: effectiveDevice(),
			startWidth: toNum(getPath(state.config, effectiveDevice() + '.width'), 100),
			startTextX: toNum(getPath(state.config, 'text.x'), 50),
			startTextY: toNum(getPath(state.config, 'text.y'), 50),
			grabOffsetX: 0, grabOffsetY: 0, moved: false
		};

		if ('text' === mode) {
			drag.grabOffsetX = event.clientX - (frame.left + frame.width * drag.startTextX / 100);
			drag.grabOffsetY = event.clientY - (frame.top + frame.height * drag.startTextY / 100);
		} else if ('focal' === mode) {
			var host = mediaBox() || frame;
			var x = toNum(getPath(state.config, drag.device + '.x'), 50);
			var y = toNum(getPath(state.config, drag.device + '.y'), 50);
			drag.grabOffsetX = event.clientX - (host.left + host.width * x / 100);
			drag.grabOffsetY = event.clientY - (host.top + host.height * y / 100);
		}
		window.addEventListener('pointermove', onPointerMove);
		window.addEventListener('pointerup', onPointerUp);
		window.addEventListener('pointercancel', onPointerUp);
	}

	function onPointerMove(event) {
		if (!drag || event.pointerId !== drag.pointerId) { return; }
		var dx = event.clientX - drag.startX, dy = event.clientY - drag.startY;
		if (Math.abs(dx) > 2 || Math.abs(dy) > 2) { drag.moved = true; }
		if (!drag.moved) { return; }

		event.preventDefault();
		drag.lastX = event.clientX;
		drag.lastY = event.clientY;
		if (rafPending) { return; }
		rafPending = true;
		window.requestAnimationFrame(function () {
			rafPending = false;
			if (drag && undefined !== drag.lastX) { applyDrag(drag.lastX, drag.lastY); }
		});
	}

	function applyDrag(clientX, clientY) {
		var frame = frameBox();
		if (!frame) { return; }
		var wrapRect = refs.previewWrap.getBoundingClientRect();
		var device = drag.device;

		if ('resize' === drag.mode) {
			var available = wrapRect.width || frame.width;
			var width = clamp(drag.startWidth + (clientX - drag.startX) / available * 100, 20, 100);
			state.config[device].width = Math.round(width * 100) / 100;
		} else if ('focal' === drag.mode) {
			var host = mediaBox() || frame;
			state.config[device].x = Math.round(clamp((clientX - drag.grabOffsetX - host.left) / host.width * 100, 0, 100) * 100) / 100;
			state.config[device].y = Math.round(clamp((clientY - drag.grabOffsetY - host.top) / host.height * 100, 0, 100) * 100) / 100;
		} else if ('text' === drag.mode) {
			state.config.text.x = Math.round(clamp((clientX - drag.grabOffsetX - frame.left) / frame.width * 100, 0, 100) * 100) / 100;
			state.config.text.y = Math.round(clamp((clientY - drag.grabOffsetY - frame.top) / frame.height * 100, 0, 100) * 100) / 100;
		}
		onConfigChanged();
	}

	function onPointerUp(event) {
		if (!drag || event.pointerId !== drag.pointerId) { return; }

		// Settle the drag on the final pointer position. requestAnimationFrame
		// is throttled (or never fires) in a backgrounded tab, so the rAF
		// throttle alone would leave the drag unapplied.
		if (drag.moved && undefined !== drag.lastX) {
			applyDrag(drag.lastX, drag.lastY);
		}

		if ('focal' === drag.mode && !drag.moved) {
			var frame = frameBox();
			if (frame) {
				var host = mediaBox() || frame;
				var device = drag.device;
				state.config[device].x = Math.round(clamp((event.clientX - host.left) / host.width * 100, 0, 100) * 100) / 100;
				state.config[device].y = Math.round(clamp((event.clientY - host.top) / host.height * 100, 0, 100) * 100) / 100;
				onConfigChanged();
			}
		}

		drag = null;
		window.removeEventListener('pointermove', onPointerMove);
		window.removeEventListener('pointerup', onPointerUp);
		window.removeEventListener('pointercancel', onPointerUp);
	}

	/* ---------------------------------------------------------- media library */

	function openMediaFrame(type, onPick) {
		if (!window.wp || !window.wp.media) {
			setStatus('The WordPress Media Library is not available on this screen.', 'error');
			return;
		}

		var frame = window.wp.media({
			title: 'video' === type ? 'Select a video' : 'Select a poster image',
			library: { type: type }, multiple: false, button: { text: 'Use this media' }
		});
		var picked = false, failed = false;

		frame.on('select', function () {
			var selection = frame.state().get('selection');
			if (!selection || !selection.first()) {
				failed = true;
				setStatus('Nothing was selected.', 'warning');
				return;
			}
			picked = true;
			onPick(selection.first().toJSON());
		});
		frame.on('error', function (error) {
			failed = true;
			setStatus('Media Library error: ' + ((error && error.message) || 'unknown error'), 'error');
		});
		frame.on('close', function () {
			// A close also follows an error; do not overwrite the error with a
			// "cancelled" notice.
			if (!picked && !failed) { setStatus('Media selection cancelled — nothing changed.', 'info'); }
			// WordPress disposes the modal view itself; calling frame.remove()
			// here leaves an empty, hidden .media-modal wrapper behind.
			if (frame.dispose) { frame.dispose(); }
		});
		frame.open();
	}

	function applyVideo(attachment) {
		if (!attachment || 'object' !== typeof attachment) { return; }
		if (attachment.type && 'video' !== attachment.type) {
			setStatus('That attachment is not a video.', 'error');
			return;
		}
		state.config.videoId = toInt(attachment.id);
		state.media.video = {
			id: toInt(attachment.id), url: String(attachment.url || ''),
			type: 'video', title: String(attachment.title || '')
		};
		onConfigChanged();
		renderPreview();
		setStatus('Video selected: ' + (attachment.title || attachment.id), 'success');
	}

	function applyPoster(attachment) {
		if (!attachment || 'object' !== typeof attachment) { return; }
		if (attachment.type && 'image' !== attachment.type) {
			setStatus('That attachment is not an image.', 'error');
			return;
		}
		state.config.posterId = toInt(attachment.id);
		state.media.poster = { id: toInt(attachment.id), url: String(attachment.url || '') };
		onConfigChanged();
		renderPreview();
		setStatus('Poster selected: ' + (attachment.title || attachment.id), 'success');
	}

	/* ---------------------------------------------------------- designs */

	function renderDesignList() {
		refs.designList.textContent = '';
		if (!state.designs.length) {
			refs.designList.appendChild(h('li', { class: 'pvs-design-empty', text: 'No designs yet — create one.' }));
			return;
		}
		state.designs.forEach(function (design) {
			var id = toInt(design.id), current = id === state.currentId;
			var button = h('button', {
				type: 'button', class: 'pvs-design-button' + (current ? ' is-current' : ''),
				'aria-current': current ? 'true' : 'false'
			}, [
				h('span', { class: 'pvs-design-name', text: String(design.title || 'Untitled design') }),
				h('span', {
					class: 'pvs-design-status is-' + (isPublished(design.status) ? 'publish' : 'draft'),
					text: isPublished(design.status) ? 'Published' : 'Draft'
				})
			]);
			button.addEventListener('click', function () { openDesign(id, false); });
			refs.designList.appendChild(h('li', { class: 'pvs-design-item' }, [button]));
		});
	}

	function refreshDesigns() {
		return api('designs').then(function (data) {
			var list = data;
			if (data && !Array.isArray(data) && Array.isArray(data.items)) { list = data.items; }
			state.designs = Array.isArray(list) ? list : [];
			renderDesignList();
			return state.designs;
		});
	}

	function loadDesigns() {
		setStatus('Loading designs…', 'info');
		return refreshDesigns().then(function (designs) {
			if (designs.length) { return openDesign(toInt(designs[0].id), true); }
			newDesign(true);
		}).catch(function (error) {
			setStatus('Could not load designs: ' + error.message, 'error');
		});
	}

	function openDesign(id, force) {
		if (!force && state.dirty && !window.confirm('You have unsaved changes. Discard them and open another design?')) {
			return Promise.resolve(null);
		}
		return api('designs/' + id).then(function (item) {
			if (!item || !item.id) { throw new Error('The server did not return that design.'); }
			applyDesign(item);
			setStatus('Opened “' + state.title + '”.', 'success');
			return item;
		}).catch(function (error) {
			setStatus('Could not open design: ' + error.message, 'error');
			return null;
		});
	}

	function applyDesign(item) {
		state.currentId = toInt(item.id);
		state.title = String(item.title || 'Untitled design');
		state.status = isPublished(item.status) ? 'publish' : 'draft';
		state.config = normalizeConfig(item.config);
		state.media = normalizeMedia(item.media);
		state.shortcode = String(item.shortcode || '');

		refs.name.value = state.title;
		refs.statusSelect.value = state.status;

		state.savedSnapshot = snapshot();
		syncControls();
		updateMediaUi();
		updateShortcodeUi();
		updateDirty();
		renderDesignList();
		renderPreview();
	}

	function newDesign(silent) {
		if (!silent && state.dirty && !window.confirm('You have unsaved changes. Discard them and start a new design?')) {
			return;
		}
		state.currentId = 0;
		state.title = 'Untitled design';
		state.status = 'draft';
		state.config = defaults();
		state.media = { video: null, poster: null };
		state.shortcode = '';

		refs.name.value = state.title;
		refs.statusSelect.value = state.status;

		// A pristine new design is the baseline, not an unsaved edit — otherwise
		// the editor would claim unsaved changes and warn before discarding
		// work the operator never did.
		state.savedSnapshot = snapshot();
		syncControls();
		updateMediaUi();
		updateShortcodeUi();
		updateDirty();
		renderPreview();
		setStatus('New design. Choose a video, then save.', 'info');
	}

	function duplicateDesign() {
		if (!state.currentId) {
			setStatus('Save this design first, then duplicate it.', 'warning');
			return;
		}
		refs.duplicateBtn.disabled = true;
		setStatus('Duplicating…', 'info');

		api('designs', {
			method: 'POST',
			body: { title: state.title + ' (copy)', status: 'draft', config: clone(state.config) }
		}).then(function (item) {
			if (!item || !item.id) { throw new Error('The server did not return the duplicated design.'); }
			return refreshDesigns().then(function () { return openDesign(toInt(item.id), true); });
		}).catch(function (error) {
			setStatus('Could not duplicate the design: ' + error.message, 'error');
		}).then(function () {
			refs.duplicateBtn.disabled = false;
		});
	}

	function saveDesign() {
		if (state.saving) { return; }

		var title = String(refs.name.value || '').trim();
		if (!title) {
			setStatus('Give the design a name before saving.', 'error');
			refs.name.focus();
			return;
		}

		var ctaUrl = String(getPath(state.config, 'text.ctaUrl') || '');
		if (ctaUrl && !safeUrl(ctaUrl)) {
			setStatus('The CTA link must be an http(s) URL or a root-relative path.', 'error');
			return;
		}

		state.title = title;
		state.status = refs.statusSelect.value;
		state.saving = true;
		updateDirty();
		setStatus('Saving…', 'info');

		var payload = { title: title, status: state.status, config: clone(state.config) };
		var path = state.currentId ? 'designs/' + state.currentId : 'designs';

		api(path, { method: 'POST', body: payload }).then(function (item) {
			if (!item || !item.id) { throw new Error('The server did not return the saved design.'); }
			return api('designs/' + toInt(item.id)).then(function (stored) {
				if (!stored || !stored.id) { throw new Error('Could not read the design back after saving.'); }

				var matches = String(stored.title || '') === payload.title
					&& String(stored.status || '') === payload.status
					&& canonical(normalizeConfig(stored.config)) === canonical(normalizeConfig(payload.config));

				applyDesign(stored);

				if (!matches) {
					// Keep the design flagged as unsaved so the operator re-checks it.
					state.savedSnapshot = null;
					updateDirty();
					setStatus('Saved, but the stored design differs from what was sent. Reload and check before publishing.', 'warning');
					return stored;
				}
				setStatus('Saved “' + stored.title + '” (' + stored.status + ').', 'success');
				return refreshDesigns().then(function () { return stored; });
			});
		}).catch(function (error) {
			setStatus('Save failed: ' + error.message, 'error');
		}).then(function () {
			state.saving = false;
			updateDirty();
		});
	}

	/* ---------------------------------------------------------- updates */

	function onConfigChanged() {
		updateDirty();
		applyPreview();
		syncControls();
		updateMediaUi();
		updateShortcodeUi();
	}

	function updateMediaUi() {
		refs.videoName.textContent = state.media.video
			? (state.media.video.title || 'Video #' + state.media.video.id) : 'No video selected';
		refs.posterName.textContent = state.media.poster
			? (state.media.poster.title || 'Poster #' + state.media.poster.id) : 'No poster selected';
	}

	function updateShortcodeUi() {
		refs.shortcode.value = state.shortcode || '';
		refs.copyBtn.disabled = !state.shortcode;
		refs.selectBtn.disabled = !state.shortcode;
	}

	function copyShortcode() {
		var value = state.shortcode || refs.shortcode.value;
		if (!value) {
			setStatus('Save the design first to generate its shortcode.', 'warning');
			return;
		}

		function fallback() {
			refs.shortcode.focus();
			refs.shortcode.select();
			if (document.execCommand) {
				try {
					if (document.execCommand('copy')) {
						setStatus('Shortcode copied to the clipboard.', 'success');
						return;
					}
				} catch (e) { /* fall through to the manual path */ }
			}
			setStatus('Copy was blocked. The shortcode is selected — press Ctrl+C (⌘C on Mac) to copy it.', 'warning');
		}

		if (navigator.clipboard && navigator.clipboard.writeText) {
			navigator.clipboard.writeText(value).then(function () {
				setStatus('Shortcode copied to the clipboard.', 'success');
			}).catch(fallback);
			return;
		}
		fallback();
	}

	/* ---------------------------------------------------------- boot */

	function boot() {
		build();
		newDesign(true);
		setDevice('desktop');
		loadDesigns();
	}

	if ('loading' === document.readyState) {
		document.addEventListener('DOMContentLoaded', boot);
	} else {
		boot();
	}
}());
