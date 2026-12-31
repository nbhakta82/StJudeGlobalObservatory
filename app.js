/* St. Jude Global Observatory: the wheel on the home page, the filters, and the data library.
   Reads window.OBS (data/observatory-data.js, written by build/prepare.py). Draws everything as SVG at the width of its
   box; asks nothing of an outside server. */
(function () {
  "use strict";
  var O = window.OBS;
  if (!O) return;
  var page = document.body.dataset.page;
  var C = O.countries, byIso = {}, M = {}, T = {}, D = {};
  C.forEach(function (c) { byIso[c.iso] = c; });
  O.measures.forEach(function (m) { M[m.id] = m; });
  O.topics.forEach(function (t) { T[t.id] = t; });
  O.datasets.forEach(function (d) { D[d.id] = d; });
  var NAVY = "#002856", RED = "#D11947", NONE = "#ecebe6", GREY = "#8a97ab", ORANGE = "#a24a00", AMBER = "#e0a100", MUTED = "#5d6b82", BORDER = "#c9d1de", SOFT = "#dfe5ee";
  var SEQ = ["#dbe9f9", "#a9cdf5", "#5f9fe0", "#1f6dc9", "#002856"];
  var Y0 = 1990, Y1 = 2026, OLD = 2015;
  var ALPHA = C.slice().sort(function (x, y) { return x.name < y.name ? -1 : 1; });

  function esc(s) { return String(s).replace(/[&<>"]/g, function (ch) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]; }); }
  function fmt(v, m) {
    if (m.kind === "words") return String(v);
    var d = Math.abs(v) < 10 ? Math.max(m.decimals, m.decimals === 0 ? 0 : 2) : m.decimals;
    if (Math.abs(v) >= 1000) d = 0;
    return v.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: d });
  }
  function yr(y) { return y == null ? "no year given" : String(y); }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : (many || one + "s")); }
  function has(n) { return n === 1 ? "has" : "have"; }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function short(m) { return m.label.length > 30 ? m.label.slice(0, 28).replace(/\s+\S*$/, "") + "…" : m.label; }
  function widthOf(el, most) { return Math.max(280, Math.min(most || 2000, Math.round(el.clientWidth || most || 440))); }
  function middle(sorted) { return sorted.length ? sorted[Math.floor(sorted.length / 2)] : null; }
  var tip = document.getElementById("tip");
  function showTip(ev, html) {
    tip.innerHTML = html; tip.style.display = "block";
    var x = ev.clientX + 14, y = ev.clientY + 14, w = tip.offsetWidth, h = tip.offsetHeight;
    if (x + w > window.innerWidth - 8) x = ev.clientX - w - 10;
    if (y + h > window.innerHeight - 8) y = ev.clientY - h - 10;
    tip.style.left = Math.max(4, x) + "px"; tip.style.top = Math.max(4, y) + "px";
  }
  function hideTip() { tip.style.display = "none"; }
  function hashOf(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 9973; return h / 9973; }
  function yearClass(y) { return y == null ? "y0" : y >= 2020 ? "y4" : y >= 2015 ? "y3" : y >= 2010 ? "y2" : "y1"; }
  var YEARCATS = [{ k: "y4", label: "2020 or later", colour: SEQ[4] }, { k: "y3", label: "2015 to 2019", colour: SEQ[3] }, { k: "y2", label: "2010 to 2014", colour: SEQ[2] }, { k: "y1", label: "before 2010", colour: SEQ[1] }, { k: "y0", label: "year not given", colour: GREY }];

  /* ---------- filters on the studies and sources pages ---------- */
  function filters(attr, itemSel, groupSel, total) {
    var chips = document.querySelectorAll(".chip[data-" + attr + "]"), note = document.getElementById("filternote");
    chips.forEach(function (chip) {
      chip.addEventListener("click", function () {
        var want = chip.dataset[attr], shown = 0;
        chips.forEach(function (c) { c.setAttribute("aria-pressed", c === chip ? "true" : "false"); });
        document.querySelectorAll(itemSel).forEach(function (it) {
          var on = !want || it.dataset[attr] === want; it.hidden = !on; if (on) shown++;
        });
        if (groupSel) document.querySelectorAll(groupSel).forEach(function (g) { g.hidden = !g.querySelector(itemSel + ":not([hidden])"); });
        note.textContent = want ? "Showing " + shown + " of " + total + ": " + chip.textContent.replace(/\s*\(\d+\)$/, "") + "." : "Showing all " + total + ".";
      });
    });
  }

  /* ---------- the wheel ---------- */
  function polar(cx, cy, r, deg) { var a = (deg - 90) * Math.PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; }
  function sector(cx, cy, r0, r1, a0, a1) {
    var p = polar(cx, cy, r1, a0), q = polar(cx, cy, r1, a1), s = polar(cx, cy, r0, a1), t = polar(cx, cy, r0, a0), big = a1 - a0 > 180 ? 1 : 0;
    return "M" + p[0].toFixed(1) + "," + p[1].toFixed(1) + "A" + r1 + "," + r1 + " 0 " + big + " 1 " + q[0].toFixed(1) + "," + q[1].toFixed(1) +
      "L" + s[0].toFixed(1) + "," + s[1].toFixed(1) + "A" + r0 + "," + r0 + " 0 " + big + " 0 " + t[0].toFixed(1) + "," + t[1].toFixed(1) + "Z";
  }
  function holdings() {
    /* for each country and subject: how many of the subject's measures have a figure, and the middle year of those figures */
    var byTopic = {}; O.topics.forEach(function (t) { byTopic[t.id] = O.measures.filter(function (m) { return m.topic === t.id; }); });
    var out = {};
    C.forEach(function (c) {
      var row = { total: 0 };
      O.topics.forEach(function (t) {
        var mine = byTopic[t.id].filter(function (m) { return m.latest[c.iso]; });
        var years = mine.map(function (m) { return m.latest[c.iso][0]; }).filter(function (y) { return y != null; }).sort(function (x, y) { return x - y; });
        row[t.id] = { have: mine.length, of: byTopic[t.id].length, year: middle(years) };
        row.total += mine.length;
      });
      out[c.iso] = row;
    });
    return out;
  }
  var SHARECATS = [{ label: "none", colour: NONE }, { label: "up to a quarter", colour: SEQ[1] }, { label: "up to half", colour: SEQ[2] }, { label: "up to three quarters", colour: SEQ[3] }, { label: "more than three quarters", colour: SEQ[4] }];
  function wheel(el, mode) {
    var S = 760, cx = S / 2, cy = S / 2, r0 = 128, r1 = 332, nT = O.topics.length, rw = (r1 - r0) / nT, gap = 6;
    var k = S / Math.max(300, el.clientWidth || S), small = k > 1.45;          /* drawing units for one pixel on the screen */
    var fsArea = Math.min(27, Math.max(14, 12.5 * k)), fsRing = Math.min(21, Math.max(14, 10.5 * k));
    // the two Americas are drawn as one arc: Northern America alone (4 countries) is too short to carry its name
    var wheelArea = function (c) { return c.area === "Northern America" || c.area === "Latin America and the Caribbean" ? "Americas" : c.area; };
    var areas = []; C.forEach(function (c) { if (areas.indexOf(wheelArea(c)) < 0) areas.push(wheelArea(c)); });
    var per = (360 - gap * areas.length) / C.length, H = holdings(), a = gap / 2, parts = [], hits = [], labels = [], defs = [];
    function shade(h) {
      if (!h.have) return NONE;
      if (mode === "age") { var k = yearClass(h.year); for (var i = 0; i < YEARCATS.length; i++) if (YEARCATS[i].k === k) return YEARCATS[i].colour; }
      var s = h.have / h.of; return s <= 0.25 ? SEQ[1] : s <= 0.5 ? SEQ[2] : s <= 0.75 ? SEQ[3] : SEQ[4];
    }
    areas.forEach(function (area, ai) {
      var start = a;
      C.filter(function (c) { return wheelArea(c) === area; }).forEach(function (c) {
        O.topics.forEach(function (t, ti) {
          var h = H[c.iso][t.id];
          parts.push('<path class="cell" data-on="' + (h.have ? "yes" : "no") + '" d="' + sector(cx, cy, r0 + ti * rw + 0.6, r0 + (ti + 1) * rw - 0.6, a + 0.12, a + per - 0.12) + '" fill="' + shade(h) + '"/>');
        });
        hits.push('<path class="spoke" data-iso="' + c.iso + '" data-a="' + a.toFixed(3) + '" d="' + sector(cx, cy, r0 - 4, r1 + 10, a, a + per) + '" fill="transparent"/>');
        a += per;
      });
      var mid = (start + a) / 2, flip = mid > 90 && mid < 270, rl = r1 + (flip ? 13 + fsArea * 0.78 : 15);
      var p = polar(cx, cy, rl, flip ? a : start), q = polar(cx, cy, rl, flip ? start : a);
      defs.push('<path id="arc' + ai + '" d="M' + p[0].toFixed(1) + "," + p[1].toFixed(1) + "A" + rl + "," + rl + " 0 0 " + (flip ? 0 : 1) + " " + q[0].toFixed(1) + "," + q[1].toFixed(1) + '"/>');
      labels.push('<text font-size="' + fsArea.toFixed(1) + '" font-weight="700" letter-spacing="' + (small ? 0.6 : 1.3) + '" fill="' + NAVY + '"><textPath href="#arc' + ai + '" startOffset="50%" text-anchor="middle">' + esc(area.toUpperCase()) + "</textPath></text>");
      a += gap;
    });
    var ringNo = O.topics.map(function (t, ti) { var p = polar(cx, cy, r0 + (ti + 0.5) * rw, 0); return '<text x="' + p[0] + '" y="' + (p[1] + fsRing * 0.36).toFixed(1) + '" font-size="' + fsRing.toFixed(1) + '" font-weight="700" text-anchor="middle" fill="' + NAVY + '" stroke="#fff" stroke-width="' + (small ? 7 : 4) + '" paint-order="stroke">' + (ti + 1) + "</text>"; }).join("");
    el.innerHTML = '<svg viewBox="0 0 ' + S + " " + S + '" font-family="inherit"><defs>' + defs.join("") + "</defs>" + parts.join("") + labels.join("") + ringNo +
      '<path id="pointed" d="" stroke="' + RED + '" stroke-width="2.4" fill="none"/><path id="notch" d="" stroke="' + RED + '" stroke-width="4" fill="none"/><g id="hub" text-anchor="middle"></g>' + hits.join("") + "</svg>";
    var hub = el.querySelector("#hub"), notch = el.querySelector("#notch"), pointed = el.querySelector("#pointed");
    function hubText(lines) {
      hub.innerHTML = lines.map(function (l) { return '<text x="' + cx + '" y="' + (cy + l[1]) + '" font-size="' + l[2] + '" font-weight="' + l[3] + '" fill="' + (l[4] || NAVY) + '">' + esc(l[0]) + "</text>"; }).join("");
    }
    function rest() {
      notch.setAttribute("d", ""); pointed.setAttribute("d", "");
      if (small) hubText([[String(O.counts.countries), -2, 84, 300], ["countries", 34, 28, 400, MUTED], [O.counts.measures + " measures", 68, 28, 400, MUTED]]);
      else hubText([[String(O.counts.countries), -8, 56, 300], ["countries and territories", 20, 15, 400, MUTED], [O.counts.measures + " measures, " + nT + " subjects", 42, 15, 400, MUTED]]);
    }
    function point(iso, a0) {
      var c = byIso[iso], mid = a0 + per / 2, p = polar(cx, cy, r1 + 4, mid), q = polar(cx, cy, r1 + 18, mid);
      pointed.setAttribute("d", sector(cx, cy, r0 - 1, r1 + 1, a0 - 0.15, a0 + per + 0.15));
      notch.setAttribute("d", "M" + p[0].toFixed(1) + "," + p[1].toFixed(1) + "L" + q[0].toFixed(1) + "," + q[1].toFixed(1));
      var words = c.name.split(" "), l1 = c.name, l2 = "";
      if (c.name.length > 17 && words.length > 1) { var h = Math.ceil(words.length / 2); l1 = words.slice(0, h).join(" "); l2 = words.slice(h).join(" "); }
      var lines = [[l1, l2 ? -36 : -20, 22, 700]]; if (l2) lines.push([l2, -11, 22, 700]);
      lines.push([H[iso].total + " of " + O.counts.measures, 26, 32, 300], ["measures have a figure", 48, 14, 400, MUTED], [c.income, 67, 14, 400, MUTED], ["Click to open", 90, 13, 700, "#c10f3a"]);
      hubText(lines);
    }
    rest();
    el.querySelectorAll(".spoke").forEach(function (s) {
      var iso = s.dataset.iso;
      s.style.cursor = "pointer";
      s.addEventListener("mouseenter", function () { point(iso, +s.dataset.a); });
      s.addEventListener("click", function () { location.href = "data.html#view=country&c=" + iso; });
    });
    el.querySelector("svg").addEventListener("mouseleave", rest);
    var key = document.getElementById("shadekey");
    if (key) key.innerHTML = mode === "age" ?
      "<li>Typical (middle) year of the country's latest figures in the subject:</li>" + '<li><i style="background:' + NONE + '"></i>no figure</li>' + [3, 2, 1, 0, 4].map(function (i) { var c = YEARCATS[i]; return '<li><i style="background:' + c.colour + '"></i>' + c.label + "</li>"; }).join("") :
      "<li>Share of the subject's measures with a figure:</li>" + SHARECATS.map(function (c) { return '<li><i style="background:' + c.colour + '"></i>' + c.label + "</li>"; }).join("");
  }
  function findCountry(text) {
    var q = text.trim().toLowerCase(); if (!q) return null;
    return C.filter(function (c) { return c.name.toLowerCase() === q || c.iso.toLowerCase() === q; })[0] ||
      C.filter(function (c) { return c.name.toLowerCase().indexOf(q) === 0; })[0] ||
      C.filter(function (c) { return c.name.toLowerCase().indexOf(q) > 0; })[0] || null;
  }

  /* ---------- the data library ---------- */
  var DEF = { view: "measure", m: "doctors", c: "KEN", a: "doctors", b: "ct_who", mode: "latest", from: "0", d: "" };
  function readState() {
    var s = {}, k; for (k in DEF) s[k] = DEF[k];
    location.hash.replace(/^#/, "").split("&").forEach(function (kv) { var i = kv.indexOf("="); if (i > 0) { var key = kv.slice(0, i); if (key in DEF) s[key] = decodeURIComponent(kv.slice(i + 1)); } });
    if (!M[s.m]) s.m = DEF.m; if (!M[s.a]) s.a = DEF.a; if (!M[s.b]) s.b = DEF.b; if (!byIso[s.c]) s.c = DEF.c;
    if (["measure", "country", "pair", "all"].indexOf(s.view) < 0) s.view = DEF.view;
    return s;
  }
  function address(s, change) {
    var t = {}, k; for (k in s) t[k] = s[k]; for (k in change) t[k] = change[k];
    var keep = { measure: ["m", "c"], country: ["c"], pair: ["a", "b", "mode", "from", "c"], all: ["d"] }[t.view];
    return "#view=" + t.view + keep.filter(function (key) { return "mcab".indexOf(key) >= 0 || t[key] !== DEF[key]; }).map(function (key) { return "&" + key + "=" + encodeURIComponent(t[key]); }).join("");
  }
  function go(change) { location.hash = address(readState(), change); }
  function measureOptions(sel, only) {
    return O.topics.map(function (t) {
      var ms = O.measures.filter(function (m) { return m.topic === t.id && (!only || only(m)); });
      return ms.length ? '<optgroup label="' + esc(t.label) + '">' + ms.map(function (m) { return '<option value="' + m.id + '"' + (m.id === sel ? " selected" : "") + ">" + esc(m.label) + (m.display !== "values" ? " (figures withheld)" : "") + "</option>"; }).join("") + "</optgroup>" : "";
    }).join("");
  }
  function countryOptions(sel) {
    return O.areas.map(function (a) {
      return '<optgroup label="' + esc(a) + '">' + ALPHA.filter(function (c) { return c.area === a; }).map(function (c) { return '<option value="' + c.iso + '"' + (c.iso === sel ? " selected" : "") + ">" + esc(c.name) + "</option>"; }).join("") + "</optgroup>";
    }).join("");
  }
  function sourceLine(m) {
    var d = D[m.dataset];
    return '<p><b>Source:</b> <a href="sources.html#' + d.id + '">' + esc(d.title) + "</a>, " + esc(d.publisher) + ".</p>";
  }
  function valueAt(m, iso, year) {
    if (m.display !== "values") return null;
    var l = m.latest[iso]; if (l && l[0] === year) return l[1];
    var s = m.series && m.series[iso]; if (!s) return null;
    for (var i = 0; i < s.length; i++) if (s[i][0] === year) return s[i][1];
    return null;
  }
  var showPick = false;
  var WITHHELD = "The library holds these figures but does not show them, because the publisher's terms of use are restrictive or were not recorded.";

  /* how each country is coloured for a measure: classes of the figure, of the answer, or of the figure's year */
  function classes(m) {
    var isos = Object.keys(m.latest), cats = [], of = {};
    if (m.display !== "values") {
      if (m.year_min === m.year_max) {
        cats = [{ k: "held", label: m.year_min == null ? "a figure is held (the source gives no year)" : "a figure is held, from " + m.year_min, colour: GREY }];
        isos.forEach(function (iso) { of[iso] = "held"; });
      } else {
        cats = YEARCATS.map(function (c) { return { k: c.k, label: c.k === "y0" ? c.label : "held, from " + c.label, colour: c.colour }; });
        isos.forEach(function (iso) { of[iso] = yearClass(m.latest[iso][0]); });
      }
    } else if (m.kind === "words") {
      var seen = {}; isos.forEach(function (iso) { seen[m.latest[iso][1]] = 1; });
      var fixed = { "Yes": NAVY, "No": ORANGE, "Don't know": GREY, "No response": AMBER };
      var order = O.income_order.filter(function (g) { return seen[g]; });
      if (order.length) cats = order.map(function (g, i) { return { k: g, label: g, colour: SEQ[i + 1] }; });
      else cats = Object.keys(fixed).filter(function (k) { return seen[k]; }).concat(Object.keys(seen).filter(function (k) { return !(k in fixed); }).sort()).map(function (k, i) { return { k: k, label: k, colour: fixed[k] || SEQ[i % 5] }; });
      isos.forEach(function (iso) { of[iso] = m.latest[iso][1]; });
    } else {
      var vals = isos.map(function (iso) { return m.latest[iso][1]; }).sort(function (x, y) { return x - y; }), cuts = [];
      for (var q = 1; q < 5; q++) cuts.push(vals[Math.min(vals.length - 1, Math.floor(q * vals.length / 5))]);
      var edges = [vals[0]].concat(cuts).concat([vals[vals.length - 1]]);
      for (var i = 0; i < 5; i++) cats.push({ k: "q" + i, label: fmt(edges[i], m) + " to " + fmt(edges[i + 1], m), colour: SEQ[i] });
      isos.forEach(function (iso) { var v = m.latest[iso][1], k = 0; cuts.forEach(function (cut) { if (v >= cut) k++; }); of[iso] = "q" + k; });
    }
    var count = {}; isos.forEach(function (iso) { count[of[iso]] = (count[of[iso]] || 0) + 1; });
    cats = cats.filter(function (c) { return count[c.k]; });
    cats.forEach(function (c) { c.n = count[c.k]; });
    return { cats: cats, of: of, colour: function (iso) { var k = of[iso]; for (var i = 0; i < cats.length; i++) if (cats[i].k === k) return cats[i].colour; return NONE; } };
  }
  function figureText(m, iso) {
    var l = m.latest[iso];
    if (!l) return "no figure";
    if (m.display !== "values") return "a figure is held, not shown (" + yr(l[0]) + ")";
    return fmt(l[1], m) + (m.kind === "words" ? "" : " " + m.unit) + " (" + yr(l[0]) + ")";
  }

  function viewMeasure(box, s) {
    var m = M[s.m], cl = classes(m), none = C.length - m.n, sc = byIso[s.c], shown = m.display === "values";
    var years = m.year_min == null ? "The source gives no year." : m.year_min === m.year_max ? "Every figure is from " + m.year_max + "." : "The latest figures run from " + m.year_min + " to " + m.year_max + "; half are from " + m.year_median + " or later.";
    var mapHow = !shown ? (cl.cats.length > 1 ? "Darker means a more recent figure. " : "") + "The colour says only that a figure is held, not how high it is." : m.kind === "words" ? "Each country's own answer." : "Countries in five groups of equal size, from the lowest fifth (pale) to the highest (dark).";
    var html = '<div class="controls"><label>Measure<select id="selm">' + measureOptions(m.id) + '</select></label><label class="narrow" style="flex-basis:240px">Country to pick out<select id="selc">' + countryOptions(s.c) + "</select></label></div>" +
      '<div class="what"><div><h2>' + esc(m.label) + '</h2><p class="unit">' + esc(cap(m.unit)) + ". " + (!shown ? "The figures are held and not shown." : "Each country's latest " + (m.kind === "words" ? "answer" : "figure") + ".") + "</p></div>" +
      '<div class="facts"><p><b>' + m.n + " of " + C.length + "</b> countries have " + (m.kind === "words" ? "an answer on record" : "a figure") + ". " + years + "</p>" + sourceLine(m) + (m.note ? "<p>" + esc(m.note) + "</p>" : "") + "</div></div>";
    if (!shown) html += '<p class="notice"><b>Figures withheld.</b> ' + WITHHELD + " You can see which countries have a figure, and from which year.</p>";
    html += '<p class="pick" id="readout" aria-live="polite"><b>' + esc(sc.name) + ":</b> " + esc(figureText(m, s.c)) + '. <a href="' + address(s, { view: "country" }) + '">Everything held for ' + esc(sc.name) + "</a></p>" +
      '<div class="split"><div class="panel"><h3>' + (shown ? "Where the figures fall" : "Which countries have a figure") + '</h3><p class="how">' + mapHow + " Pale grey: no figure. " + esc(sc.name) + ' is outlined in red; choose another on the map or in the list above.</p>' +
      '<div class="chart map" id="map"></div><ul class="legend" id="legend"></ul></div>' +
      '<div><div class="panel"><h3>By income group</h3><div class="chart" id="strip"></div></div><div class="panel"><h3>The year of each country\'s latest figure</h3><div class="chart" id="years"></div></div></div></div>' +
      '<details class="more"><summary>Show the table: ' + (shown ? "every country's figure and its year" : "which countries have a figure, and its year") + ', in alphabetical order</summary><div class="scroll"><table class="t"><thead><tr><th>Country</th><th>Income group</th><th class="r">' + (m.kind === "words" ? "Answer" : "Figure") + '</th><th class="r">Year</th></tr></thead><tbody>' +
      ALPHA.map(function (c) {
        var l = m.latest[c.iso];
        return "<tr><td>" + esc(c.name) + "</td><td>" + esc(c.income) + '</td><td class="r">' + (!l ? "no figure" : !shown ? "held, not shown" : esc(fmt(l[1], m))) + '</td><td class="r">' + (l ? yr(l[0]) : "") + "</td></tr>";
      }).join("") + "</tbody></table></div></details>";
    box.innerHTML = html;
    document.getElementById("selm").addEventListener("change", function (ev) { go({ m: ev.target.value }); });
    document.getElementById("selc").addEventListener("change", function (ev) { go({ c: ev.target.value }); });

    // map
    var chosen = "";
    var shapes = O.world.map(function (w) {
      var iso = w[0], fill = byIso[iso] && m.latest[iso] ? cl.colour(iso) : NONE;
      var shape = w[2] ? '<path d="' + w[2] + '"' : '<circle cx="' + w[3][0] + '" cy="' + w[3][1] + '" r="3"';
      if (iso === s.c) chosen = shape.replace("r=\"3\"", "r=\"5\"") + ' class="halo"/>' + shape.replace("r=\"3\"", "r=\"5\"") + ' class="sel" fill="none" pointer-events="none"/>';
      return shape + ' fill="' + fill + '" data-iso="' + iso + '"/>';
    });
    var mapEl = document.getElementById("map");
    mapEl.innerHTML = '<svg viewBox="0 0 1000 440" role="img" aria-label="World map of ' + esc(m.label) + ": " + m.n + " of " + C.length + ' countries have a figure. The table below holds the same facts.">' + shapes.join("") + chosen + "</svg>";
    mapEl.querySelectorAll("[data-iso]").forEach(function (p) {
      var iso = p.dataset.iso, c = byIso[iso]; if (!c) { p.style.cursor = "default"; return; }
      p.addEventListener("mousemove", function (ev) { showTip(ev, "<b>" + esc(c.name) + "</b>" + esc(figureText(m, iso))); });
      p.addEventListener("mouseleave", hideTip);
      p.addEventListener("click", function () { hideTip(); go({ c: iso }); });
    });
    document.getElementById("legend").innerHTML = (shown && m.kind !== "words" ? '<li class="unitkey">' + esc(cap(m.unit)) + ":</li>" : "") +
      cl.cats.map(function (c) { return '<li><i style="background:' + c.colour + '"></i>' + esc(c.label) + " (" + c.n + ")</li>"; }).join("") + '<li class="gapkey"><i style="background:' + NONE + '"></i>no figure (' + none + ")</li>";

    // by income group
    var strip = document.getElementById("strip"), W = widthOf(strip, 620), left = 6, right = W - 10, groups = O.income_order;
    if (shown && m.kind !== "words") {
      var all = Object.keys(m.latest).map(function (iso) { return m.latest[iso][1]; }), lo = Math.min.apply(null, all), hi = Math.max.apply(null, all), rowH = 68;
      if (lo > 0 && lo < hi * 0.2) lo = 0; if (hi === lo) hi = lo + 1;
      var X = function (v) { return left + (right - left) * (v - lo) / (hi - lo); }, ay = 22 + 4 * rowH, g = "";
      [lo, (lo + hi) / 2, hi].forEach(function (v, i) {
        g += '<line x1="' + X(v).toFixed(1) + '" x2="' + X(v).toFixed(1) + '" y1="14" y2="' + (ay - 12) + '" stroke="' + SOFT + '"/><text x="' + X(v).toFixed(1) + '" y="' + (ay + 4) + '" font-size="12" fill="' + MUTED + '" text-anchor="' + ["start", "middle", "end"][i] + '">' + fmt(v, m) + "</text>";
      });
      groups.forEach(function (grp, gi) {
        var y = 22 + gi * rowH, isos = Object.keys(m.latest).filter(function (iso) { return byIso[iso].income === grp; });
        var vs = isos.map(function (iso) { return m.latest[iso][1]; }).sort(function (x, z) { return x - z; }), med = middle(vs);
        g += '<text x="' + left + '" y="' + (y - 6) + '" font-size="12.5" fill="' + NAVY + '" stroke="#fff" stroke-width="3" paint-order="stroke">' + esc(grp) + ": " + plural(vs.length, "country", "countries") + (med != null ? ", middle " + fmt(med, m) : "") + "</text>";
        isos.forEach(function (iso) { if (iso !== s.c) g += '<circle cx="' + X(m.latest[iso][1]).toFixed(1) + '" cy="' + (y + 6 + 30 * hashOf(iso)).toFixed(1) + '" r="3.4" fill="' + NAVY + '" fill-opacity="0.45" data-iso="' + iso + '"/>'; });
        if (med != null) g += '<line x1="' + X(med).toFixed(1) + '" x2="' + X(med).toFixed(1) + '" y1="' + (y + 1) + '" y2="' + (y + 41) + '" stroke="' + NAVY + '" stroke-width="2.4"/>';
        if (m.latest[s.c] && sc.income === grp) g += '<circle cx="' + X(m.latest[s.c][1]).toFixed(1) + '" cy="' + (y + 21) + '" r="6" fill="' + RED + '" stroke="#fff" stroke-width="2" data-iso="' + s.c + '"/>';
      });
      strip.innerHTML = '<p class="how">One dot for each country. The upright bar marks the middle value of the group. ' + (m.latest[s.c] ? "The red dot is " + esc(sc.name) + "." : esc(sc.name) + " has no figure.") + '</p><svg viewBox="0 0 ' + W + " " + (ay + 10) + '" width="' + W + '" role="img" aria-label="Figures by income group; the table below holds them.">' + g + "</svg>" +
        '<p class="how" style="margin:2px 0 0;text-align:right">' + esc(m.unit) + "</p>";
      strip.querySelectorAll("circle").forEach(function (ci) {
        var iso = ci.dataset.iso;
        ci.addEventListener("mousemove", function (ev) { showTip(ev, "<b>" + esc(byIso[iso].name) + "</b>" + esc(figureText(m, iso))); });
        ci.addEventListener("mouseleave", hideTip);
        ci.addEventListener("click", function () { hideTip(); go({ c: iso }); });
        ci.style.cursor = "pointer";
      });
    } else {
      var g2 = "";
      groups.forEach(function (grp, gi) {
        var y = 24 + gi * 54, members = C.filter(function (c) { return c.income === grp; }), x = left, wAll = right - left, counts = [];
        cl.cats.forEach(function (cat) {
          var k = members.filter(function (c) { return cl.of[c.iso] === cat.k; }).length, w = wAll * k / members.length;
          if (k) { g2 += '<rect x="' + x.toFixed(1) + '" y="' + y + '" width="' + Math.max(0, w - 1).toFixed(1) + '" height="18" fill="' + cat.colour + '"><title>' + esc(cat.label) + ": " + k + "</title></rect>"; x += w; counts.push(cat.label + " " + k); }
        });
        var rest = members.length - m.by_income[grp];
        if (rest) counts.push("no figure " + rest);
        g2 += '<rect x="' + x.toFixed(1) + '" y="' + y + '" width="' + Math.max(0, right - x).toFixed(1) + '" height="18" fill="' + NONE + '"/>';
        g2 += '<text x="' + left + '" y="' + (y - 7) + '" font-size="12.5" fill="' + NAVY + '">' + esc(grp) + " (" + members.length + '): <tspan fill="' + MUTED + '">' + esc(shown ? counts.join(", ") : m.by_income[grp] + " have a figure" + (rest ? ", " + rest + " do not" : "")) + "</tspan></text>";
      });
      strip.innerHTML = '<p class="how">Each bar is all the countries of one income group, coloured as on the map; the numbers are countries.</p><svg viewBox="0 0 ' + W + ' 236" width="' + W + '" role="img" aria-label="Countries by income group and ' + (shown ? "answer" : "whether a figure is held") + '.">' + g2 + "</svg>";
    }

    // years of the latest figures
    var yEl = document.getElementById("years");
    if (m.year_min == null) yEl.innerHTML = '<p class="how">The source gives no year for its figures.</p>';
    else if (m.year_min === m.year_max) yEl.innerHTML = '<p class="how">Every figure is from ' + m.year_max + (m.cap ? ": the United Nations' figure for this year. Later years are projections and are left out." : ".") + "</p>";
    else {
      var cnt = {}, topN = 0, a0 = m.year_min, a1 = m.year_max, n = a1 - a0 + 1, YW = widthOf(yEl, 620), bw = (YW - 8) / n, bars = "", ranked;
      Object.keys(m.latest).forEach(function (iso) { var y = m.latest[iso][0]; if (y != null) { cnt[y] = (cnt[y] || 0) + 1; if (cnt[y] > topN) topN = cnt[y]; } });
      ranked = Object.keys(cnt).sort(function (p, q) { return cnt[q] - cnt[p]; });
      for (var y = a0; y <= a1; y++) {
        var k = cnt[y] || 0, h = 92 * k / topN, bx = 4 + (y - a0) * bw, mine = m.latest[s.c] && m.latest[s.c][0] === y;
        bars += '<rect x="' + (bx + 0.5).toFixed(1) + '" y="' + (112 - h).toFixed(1) + '" width="' + Math.max(1, bw - 1).toFixed(1) + '" height="' + h.toFixed(1) + '" fill="' + (mine ? RED : NAVY) + '"><title>' + y + ": " + plural(k, "country", "countries") + "</title></rect>";
        if (k && (bw >= 20 || ranked.indexOf(String(y)) < 3)) bars += '<text x="' + (bx + bw / 2).toFixed(1) + '" y="' + (108 - h).toFixed(1) + '" font-size="12" font-weight="700" fill="' + (mine ? "#c10f3a" : NAVY) + '" text-anchor="middle">' + k + "</text>";
      }
      var ticks = "";
      for (var ty = Math.ceil(a0 / 5) * 5; ty <= a1; ty += 5) if (ty - a0 > 1 && a1 - ty > 1) ticks += '<text x="' + (4 + (ty - a0 + 0.5) * bw).toFixed(1) + '" y="128" font-size="12" fill="' + MUTED + '" text-anchor="middle">' + ty + "</text>";
      bars += '<line x1="4" x2="' + (YW - 4) + '" y1="112.5" y2="112.5" stroke="' + NAVY + '"/><text x="4" y="128" font-size="12" fill="' + MUTED + '">' + a0 + "</text>" + ticks + '<text x="' + (YW - 4) + '" y="128" font-size="12" fill="' + MUTED + '" text-anchor="end">' + a1 + "</text>";
      yEl.innerHTML = '<p class="how">How many countries have their latest figure from each year; the numbers on the bars are countries. Most often ' + ranked[0] + "." + (m.latest[s.c] ? " The red bar is the year of " + esc(sc.name) + "'s figure." : "") + '</p><svg viewBox="0 0 ' + YW + ' 134" width="' + YW + '" role="img" aria-label="Years of the latest figures, from ' + a0 + " to " + a1 + '.">' + bars + "</svg>";
    }
  }

  function XT(y, W) { W = W || 300; return 6 + (W - 12) * (Math.max(Y0, Math.min(Y1, y)) - Y0) / (Y1 - Y0); }       /* a year's place on a line W wide */
  function axisLabels(W) {
    return [Y0, 2000, 2010, 2020].map(function (y) { return '<span style="left:' + (W ? XT(y, W).toFixed(1) + "px" : (XT(y) / 3).toFixed(2) + "%") + '">' + y + "</span>"; }).join("");
  }
  function timeline(m, iso, W) {
    var ys = m.years[iso] || [], l = m.latest[iso];
    if (l && l[0] == null && !ys.length) return '<span class="noyear">the source gives no year</span>';
    var g = '<line x1="6" x2="' + (W - 6) + '" y1="11" y2="11" stroke="' + BORDER + '"/>';
    [2000, 2010, 2020].forEach(function (y) { g += '<line x1="' + XT(y, W).toFixed(1) + '" x2="' + XT(y, W).toFixed(1) + '" y1="5" y2="17" stroke="' + BORDER + '"/>'; });
    ys.forEach(function (y) { if (!l || y !== l[0]) g += '<circle cx="' + XT(y, W).toFixed(1) + '" cy="11" r="2.3" fill="' + (m.cap && y > m.cap ? "#fff" : NAVY) + '" stroke="' + NAVY + '" stroke-width="0.8" fill-opacity="' + (m.cap && y > m.cap ? 1 : 0.45) + '" stroke-opacity="0.45"/>'; });
    if (l && l[0] != null) g += '<circle cx="' + XT(l[0], W).toFixed(1) + '" cy="11" r="4.6" fill="' + (m.display === "values" ? NAVY : "#fff") + '" stroke="' + NAVY + '" stroke-width="1.6"/>';
    return '<svg viewBox="0 0 ' + W + ' 22" width="' + W + '" height="22" role="img" aria-label="' + (ys.length ? "Years with a figure: " + (ys.length > 6 ? ys[0] + " to " + ys[ys.length - 1] + ", " + ys.length + " years" : ys.join(", ")) : "No dated figure") + '">' + g + "</svg>";
  }
  function viewCountry(box, s) {
    var c = byIso[s.c], mine = O.measures.filter(function (m) { return m.latest[c.iso]; }), kids = M.children_0_14 && M.children_0_14.latest[c.iso];
    var nShown = mine.filter(function (m) { return m.display === "values"; }).length, nHeld = mine.length - nShown, nNone = O.measures.length - mine.length;
    var html = '<div class="controls"><label>Country or territory<select id="selc">' + countryOptions(c.iso) + "</select></label></div>" +
      '<div class="chead"><div><p class="eyebrow">' + esc(c.region) + " · " + esc(c.income) + "</p><h2>" + esc(c.name) + "</h2></div>" +
      (kids ? '<div class="big"><b>' + fmt(kids[1], M.children_0_14) + '</b><span class="small muted">children aged 0 to 14 in ' + kids[0] + " (United Nations)</span></div>" : "") + "</div>" +
      '<p class="lead" style="margin:14px 0 8px">Of ' + O.measures.length + ' measures, <b style="color:var(--navy)">' + nShown + "</b> show a figure" + (nHeld ? ", <b style=\"color:var(--navy)\">" + nHeld + "</b> have a figure that is held but not shown" : "") + (nNone ? ", and <b style=\"color:var(--navy)\">" + nNone + "</b> have no figure" : "") + ".</p>" +
      (nHeld ? '<p class="small muted" style="margin:0 0 6px"><b>Held, not shown:</b> ' + WITHHELD.charAt(0).toLowerCase() + WITHHELD.slice(1) + "</p>" : "") +
      '<ul class="dotkey" aria-label="What the marks on the line mean"><li><svg viewBox="0 0 18 14"><circle cx="9" cy="7" r="2.6" fill="' + NAVY + '" fill-opacity="0.45"/></svg>a year with a figure</li><li><svg viewBox="0 0 18 14"><circle cx="9" cy="7" r="5" fill="' + NAVY + '"/></svg>the latest figure</li><li><svg viewBox="0 0 18 14"><circle cx="9" cy="7" r="4.4" fill="#fff" stroke="' + NAVY + '" stroke-width="1.6"/></svg>the latest figure, held but not shown</li><li><svg viewBox="0 0 18 14"><circle cx="9" cy="7" r="2.6" fill="#fff" stroke="' + NAVY + '" stroke-opacity="0.5"/></svg>a projection</li><li>Years before ' + Y0 + ' sit at the left end.</li></ul>' +
      '<div class="axisnote"><div>Measure</div><div>Latest figure</div><div class="ax" id="cax"></div></div>';
    O.topics.forEach(function (t) {
      var ms = O.measures.filter(function (m) { return m.topic === t.id; }), k = ms.filter(function (m) { return m.latest[c.iso]; }).length;
      var held = ms.filter(function (m) { return m.latest[c.iso] && m.display !== "values"; }).length;
      html += '<h3 class="ctopic">' + esc(t.label) + "<span>" + k + " of " + ms.length + " have a figure" + (held ? ", " + held + " of them held and not shown" : "") + "</span></h3>";
      ms.forEach(function (m) {
        var l = m.latest[c.iso], v;
        if (!l) v = '<div class="v gap">no figure</div>';
        else if (m.display !== "values") v = '<div class="v held">held, not shown<small>' + yr(l[0]) + "</small></div>";
        else v = '<div class="v">' + esc(fmt(l[1], m)) + "<small>" + (m.kind === "words" ? "" : esc(m.unit) + ", ") + yr(l[0]) + "</small></div>";
        html += '<div class="crow"><div><a href="' + address(s, { view: "measure", m: m.id }) + '">' + esc(m.label) + "</a></div>" + v + '<div class="line" data-m="' + m.id + '"></div></div>';
      });
    });
    if (O.profile) html += '<h3 class="ctopic">Hospital surveys: PrOFILE<span>described only</span></h3><p class="pnote">The PrOFILE hospital surveys are described in the library with their totals. No figure is shown by country or by hospital, so nothing is listed here for ' + esc(c.name) + '. <a href="' + address(s, { view: "all" }) + '">What PrOFILE asks about</a></p>';
    box.innerHTML = html;
    var first = box.querySelector(".crow .line"), LW = Math.max(160, Math.round(first.clientWidth));
    box.querySelectorAll(".crow .line").forEach(function (el) { el.innerHTML = timeline(M[el.dataset.m], c.iso, LW); });
    document.getElementById("cax").innerHTML = axisLabels(LW);
    document.getElementById("selc").addEventListener("change", function (ev) { go({ c: ev.target.value }); });
  }

  function rail(W, A, B, r, shared) {
    /* one country's two figures on a line of years: where each latest figure sits and, in shared mode, the year both have */
    var extra = [], x = function (y) { return 12 + (W - 24) * (Math.max(Y0, Math.min(Y1, y)) - Y0) / (Y1 - Y0); }, g = "";
    if (shared && r.sh != null) { if (r.la !== r.sh) extra.push([r.la, true, A]); if (r.lb !== r.sh) extra.push([r.lb, false, B]); }
    var base = 78 + 17 * extra.length;                 /* a line of its own for each figure that is not used, then the years */
    g += '<line x1="12" x2="' + (W - 12) + '" y1="40" y2="40" stroke="' + GREY + '"/>';
    [Y0, 2000, 2010, 2020].forEach(function (y) { g += '<line x1="' + x(y) + '" x2="' + x(y) + '" y1="36" y2="44" stroke="' + GREY + '"/><text x="' + x(y) + '" y="' + (base + 20) + '" font-size="12" fill="' + MUTED + '" text-anchor="' + (y === Y0 ? "start" : "middle") + '">' + y + "</text>"; });
    function mark(y, up, m) {
      if (y == null) return;
      var cx = x(y), end = cx > W * 0.6;
      g += '<circle cx="' + cx.toFixed(1) + '" cy="' + (up ? 30 : 50) + '" r="5.5" fill="' + NAVY + '"/>';
      g += '<text x="' + (cx + (end ? -10 : 10)).toFixed(1) + '" y="' + (up ? 17 : 70) + '" font-size="12.5" font-weight="700" fill="' + NAVY + '" text-anchor="' + (end ? "end" : "start") + '" stroke="#f4f6fa" stroke-width="3" paint-order="stroke">' + esc(short(m)) + ", " + y + "</text>";
    }
    if (shared && r.sh != null) {
      g += '<line x1="' + x(r.sh) + '" x2="' + x(r.sh) + '" y1="30" y2="50" stroke="' + NAVY + '" stroke-width="3"/>';
      mark(r.sh, true, A); mark(r.sh, false, B);
      extra.forEach(function (e, i) {
        var cx = x(e[0]), cy = e[1] ? 30 : 50, end = cx > W * 0.6, ly = 88 + 17 * i;
        g += '<circle cx="' + cx.toFixed(1) + '" cy="' + cy + '" r="5" fill="#f4f6fa" stroke="' + MUTED + '" stroke-width="1.6"/><line x1="' + cx.toFixed(1) + '" x2="' + cx.toFixed(1) + '" y1="' + (cy + 6) + '" y2="' + (ly - 11) + '" stroke="' + BORDER + '"/>';
        g += '<text x="' + (cx + (end ? 6 : -6)).toFixed(1) + '" y="' + ly + '" font-size="12.5" fill="' + MUTED + '" text-anchor="' + (end ? "end" : "start") + '">' + esc(short(e[2])) + ": its latest is " + e[0] + ", not used here</text>";
      });
    } else { mark(r.la, true, A); mark(r.lb, false, B); }
    return '<svg class="rail" viewBox="0 0 ' + W + " " + (base + 26) + '" width="' + W + '" role="img" aria-label="The years of the two figures on a line from ' + Y0 + " to " + Y1 + '.">' + g + "</svg>";
  }
  function viewPair(box, s) {
    var A = M[s.a], B = M[s.b], from = +s.from || 0, shared = s.mode === "shared";
    var dated = function (m) { return m.year_min != null; };
    var rows = ALPHA.map(function (c) {
      var ya = (A.years[c.iso] || []).filter(function (y) { return y >= from && (!A.cap || y <= A.cap); }), yb = (B.years[c.iso] || []).filter(function (y) { return y >= from && (!B.cap || y <= B.cap); });
      var la = ya.length ? ya[ya.length - 1] : null, lb = yb.length ? yb[yb.length - 1] : null, sh = null;
      for (var i = ya.length - 1; i >= 0 && sh == null; i--) if (yb.indexOf(ya[i]) >= 0) sh = ya[i];
      var st = la == null && lb == null ? "none" : la == null ? "b" : lb == null ? "a" : (shared ? sh != null : la === lb) ? "same" : "diff";
      var year = st === "same" ? (shared ? sh : la) : null;
      return { c: c, la: la, lb: lb, sh: sh, st: st, year: year, old: year != null && year < OLD };
    });
    var both = rows.filter(function (r) { return r.la != null && r.lb != null; }), same = rows.filter(function (r) { return r.st === "same"; }), third;
    if (shared) third = "<b>" + same.filter(function (r) { return r.old; }).length + "</b><span>of those " + same.length + " last had both before " + OLD + ".</span>";
    else { var gaps = both.map(function (r) { return Math.abs(r.la - r.lb); }).sort(function (x, y) { return x - y; }); third = "<b>" + (middle(gaps) || 0) + "<small>years</small></b><span>is the middle gap between the two latest figures.</span>"; }
    var glyph = { same: '<circle cx="7" cy="6" r="3.4" fill="#fff"/><circle cx="17" cy="6" r="3.4" fill="#fff"/><rect x="7" y="4.6" width="10" height="2.8" fill="#fff"/>',
      old: '<circle cx="7" cy="6" r="3.4" fill="' + NAVY + '"/><circle cx="17" cy="6" r="3.4" fill="' + NAVY + '"/><rect x="7" y="4.6" width="10" height="2.8" fill="' + NAVY + '"/>',
      diff: '<circle cx="5" cy="6" r="3.4" fill="#5b4300"/><circle cx="19" cy="6" r="3.4" fill="#5b4300"/>', a: '<circle cx="5" cy="6" r="3.4" fill="' + MUTED + '"/>', b: '<circle cx="19" cy="6" r="3.4" fill="' + MUTED + '"/>', none: '<rect x="8" y="5" width="8" height="2" fill="' + GREY + '"/>' };
    var kindOf = function (r) { return r.st === "same" && r.old ? "old" : r.st; };
    var words = { same: (shared ? "a shared year, " : "same year, ") + OLD + " or later", old: (shared ? "a shared year" : "same year") + ", before " + OLD, diff: shared ? "both, but no year with both" : "both, in different years", a: "only " + short(A), b: "only " + short(B), none: "neither" };
    var count = {}; rows.forEach(function (r) { var k = kindOf(r); count[k] = (count[k] || 0) + 1; });
    var sel = rows.filter(function (r) { return r.c.iso === s.c; })[0];
    function line(m, y) { if (y == null) return "no figure" + (from ? " from " + from + " or later" : ""); var v = valueAt(m, sel.c.iso, y); return (v == null ? "a figure is held, not shown," : fmt(v, m) + (m.kind === "words" ? "" : " " + m.unit)) + " in " + y; }
    var useShared = shared && sel.sh != null;
    var html = '<div class="controls"><label>First measure<select id="sela">' + measureOptions(A.id, dated) + '</select></label><label>Second measure<select id="selb">' + measureOptions(B.id, dated) + "</select></label>" +
      '<div><div class="small muted" style="font-weight:700;letter-spacing:.06em;text-transform:uppercase;margin-bottom:4px">Which year to take</div><div class="seg" role="group" aria-label="Which year to take"><button data-mode="latest" aria-pressed="' + (!shared) + '">Latest for each</button><button data-mode="shared" aria-pressed="' + shared + '">Latest shared year</button></div></div>' +
      '<label class="narrow">Earliest year accepted<select id="self">' + [["0", "Any year"], ["2000", "2000"], ["2010", "2010"], ["2015", "2015"], ["2020", "2020"]].map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === s.from ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select></label></div>" +
      '<div class="what"><div><h2>' + esc(A.label) + " and " + esc(B.label) + '</h2><p class="unit">Are a country\'s two figures from the same year?</p></div><div class="facts"><p>' +
      (shared ? "<b>Latest shared year:</b> for each country, the most recent year in which both measures have a figure. More countries match; the price is older figures." : "<b>Latest for each:</b> for each country, the latest figure of each measure. This is what most maps and tables show, without the years.") + "</p><p>Matching years does not make two definitions the same.</p></div></div>" +
      '<div class="pairsum"><div><b>' + both.length + "</b><span>of " + C.length + ' countries have a figure for both.</span></div><div class="hot"><b>' + same.length + "</b><span>of those " + both.length + " " + has(same.length) + (shared ? " at least one year with both figures." : " both latest figures from the same year.") + "</span></div><div>" + third + "</div></div>" +
      '<div class="pick" id="readout" aria-live="polite"><label class="small muted" style="display:block;margin-bottom:4px">Chosen country (outlined in red among the tiles) <select id="selc" style="font:inherit;font-weight:700;color:var(--navy);padding:6px 8px;min-height:40px;border:1px solid var(--border);border-radius:4px;background:#fff;max-width:100%">' + countryOptions(s.c) + "</select></label>" +
      esc(A.label) + ": <b>" + esc(line(A, useShared ? sel.sh : sel.la)) + "</b>. " + esc(B.label) + ": <b>" + esc(line(B, useShared ? sel.sh : sel.lb)) + "</b>. " +
      (sel.la != null && sel.lb != null ? (sel.sh != null ? "Latest year with both: " + sel.sh + "." : "No year with both.") : "") + ' <a href="' + address(s, { view: "country" }) + '">Everything held for ' + esc(sel.c.name) + '</a><div id="railbox"></div></div>' +
      '<ul class="legend" style="margin:0 0 14px">' + ["same", "old", "diff", "a", "b", "none"].filter(function (k) { return count[k]; }).map(function (k) { return '<li><span class="tile ' + (k === "old" ? "same old" : k) + '" style="width:38px;height:24px;aspect-ratio:auto;display:inline-grid;grid-template-rows:1fr;cursor:default"><svg viewBox="0 0 24 12" aria-hidden="true">' + glyph[k] + "</svg></span>" + esc(words[k]) + " (" + count[k] + ")</li>"; }).join("") + "</ul>" +
      '<p class="small muted" style="margin:0 0 10px">One tile for each country, in alphabetical order by name; the letters are the country\'s three-letter code. A tile with a year shows the year both figures share. Choose a tile to read that country above.</p>' +
      '<div class="tiles" id="tiles">' + rows.map(function (r) {
        var k = kindOf(r);
        return '<button class="tile ' + (k === "old" ? "same old" : k) + (r.c.iso === s.c ? " sel" : "") + '" data-iso="' + r.c.iso + '" aria-label="' + esc(r.c.name) + ": " + esc(words[k]) + (r.year ? " (" + r.year + ")" : "") + '"><svg viewBox="0 0 24 12" aria-hidden="true">' + glyph[k] + "</svg><span>" + r.c.iso + "</span>" + (r.year ? "<small>" + r.year + "</small>" : "") + "</button>";
      }).join("") + "</div>";
    box.innerHTML = html;
    var rb = document.getElementById("railbox");
    if (sel.la != null || sel.lb != null) rb.innerHTML = rail(widthOf(rb, 560), A, B, sel, shared);
    if (showPick) {                 /* after a tile is chosen, bring the chosen country's figures into sight */
      showPick = false;
      var pick = document.getElementById("readout"), at = pick.getBoundingClientRect();
      if (at.top < 0 || at.bottom > window.innerHeight) pick.scrollIntoView({ block: "center" });
    }
    document.getElementById("sela").addEventListener("change", function (ev) { go({ a: ev.target.value }); });
    document.getElementById("selb").addEventListener("change", function (ev) { go({ b: ev.target.value }); });
    document.getElementById("self").addEventListener("change", function (ev) { go({ from: ev.target.value }); });
    document.getElementById("selc").addEventListener("change", function (ev) { go({ c: ev.target.value }); });
    box.querySelectorAll(".seg button").forEach(function (b) { b.addEventListener("click", function () { go({ mode: b.dataset.mode }); }); });
    box.querySelectorAll(".tiles .tile").forEach(function (t) {
      var iso = t.dataset.iso;
      t.addEventListener("click", function () { showPick = true; go({ c: iso }); });
      t.addEventListener("mousemove", function (ev) { showTip(ev, "<b>" + esc(byIso[iso].name) + "</b>" + esc(t.getAttribute("aria-label").split(": ")[1])); });
      t.addEventListener("mouseleave", hideTip);
    });
  }

  function viewAll(box, s) {
    var only = s.d && D[s.d] ? s.d : "", list = O.measures.filter(function (m) { return !only || m.dataset === only; });
    var html = (only ? '<p class="notice">Showing the ' + plural(list.length, "measure") + " of <b>" + esc(D[only].title) + '</b>. <a href="#view=all">Show all ' + O.measures.length + "</a></p>" : "") +
      '<div class="what"><div><h2>' + (only ? plural(list.length, "measure") : O.measures.length + " measures: " + O.counts.measures_with_values + " show their figures, " + O.counts.measures_coverage_only + " are withheld") + '</h2><p class="unit">Choose a measure to see it across the world.' + (!only && O.profile ? " At the end of the list: the " + O.profile.modules.length + " modules of the PrOFILE hospital surveys, described only." : "") + '</p></div><div class="facts"><p><b>The bar</b> counts the countries with a figure, of ' + C.length + ", by income group. <b>The strip of years</b> is darker where more countries have their latest figure from that year; the number beside it is the middle year.</p></div></div>" +
      '<ul class="legend" style="margin:0 0 10px">' + O.income_order.map(function (g, i) { return '<li><i style="background:' + SEQ[i + 1] + '"></i>' + esc(g) + "</li>"; }).join("") + '<li class="gapkey"><i style="background:' + NONE + '"></i>no figure</li></ul>' +
      '<div class="mlist"><div class="mhead"><div>Measure</div><div>Countries with a figure</div><div style="text-align:right">of ' + C.length + '</div><div class="ax">' + axisLabels() + "</div><div>Middle year</div><div>On these pages</div></div>";
    O.topics.forEach(function (t) {
      var ms = list.filter(function (m) { return m.topic === t.id; }); if (!ms.length) return;
      html += '<h3 class="ctopic">' + esc(t.label) + "<span>" + plural(ms.length, "measure") + "</span></h3>";
      ms.forEach(function (m) {
        var x = 0, bar = '<rect x="0" y="3" width="200" height="10" fill="' + NONE + '"/>';
        O.income_order.forEach(function (g, i) { var k = m.by_income[g]; bar += '<rect x="' + x + '" y="3" width="' + k + '" height="10" fill="' + SEQ[i + 1] + '"><title>' + esc(g) + ": " + k + "</title></rect>"; x += k; });
        var cnt = {}, most = 0, cw = 288 / (Y1 - Y0), yrs = '<line x1="6" x2="294" y1="8" y2="8" stroke="' + BORDER + '"/>';
        Object.keys(m.latest).forEach(function (iso) { var y = m.latest[iso][0]; if (y != null) { y = Math.max(Y0, y); cnt[y] = (cnt[y] || 0) + 1; if (cnt[y] > most) most = cnt[y]; } });
        [2000, 2010, 2020].forEach(function (y) { yrs += '<line x1="' + XT(y).toFixed(1) + '" x2="' + XT(y).toFixed(1) + '" y1="1" y2="15" stroke="' + BORDER + '"/>'; });
        Object.keys(cnt).forEach(function (y) { yrs += '<rect x="' + (XT(+y) - cw / 2).toFixed(1) + '" y="2" width="' + cw.toFixed(1) + '" height="12" fill="' + NAVY + '" fill-opacity="' + (0.12 + 0.88 * cnt[y] / most).toFixed(2) + '"><title>' + y + ": " + plural(cnt[y], "country", "countries") + "</title></rect>"; });
        var label = m.display === "values" ? "Figures shown" : "Figures withheld";
        html += '<a class="mrow" href="' + address(s, { view: "measure", m: m.id }) + '"><b>' + esc(m.label) + '</b><span class="bar"><svg viewBox="0 0 200 16" preserveAspectRatio="none" role="img" aria-label="' + m.n + " of " + C.length + ' countries">' + bar + '</svg></span><span class="cnt">' + m.n + "<small> of " + C.length + ' countries have a figure</small></span><span class="yrs">' + (m.year_min == null ? '<span class="noyear">the source gives no year</span>' : '<svg viewBox="0 0 300 16" preserveAspectRatio="none" role="img" aria-label="latest figures from ' + m.year_min + " to " + m.year_max + '">' + yrs + "</svg>") + '</span><span class="mid">' + (m.year_median == null ? "" : m.year_median) + '</span><span class="tag ' + m.display + '">' + label + "</span></a>";
      });
    });
    html += "</div>";                       /* the list ends here, and with it the header that follows the reader down the page */
    if (!only && O.profile) html += profileBlock();
    box.innerHTML = html;
  }
  function profileBlock() {
    /* PrOFILE: described only, with its totals. No figure by hospital or by country is in the data file. */
    var P = O.profile;
    return '<section class="pblock" id="profile"><h3 class="ctopic">Hospital surveys: PrOFILE<span>' + P.modules.length + ' modules, described only</span></h3>' +
      '<p class="pnote"><b>Figures withheld.</b> ' + esc(P.what) + " " + P.hospitals + " hospitals in " + P.countries + " countries, " + P.year_min + " to " + P.year_max +
      '. Only the modules are described here: no figure by hospital or by country is shown. <a href="sources.html#profile">About this source</a></p>' +
      P.modules.map(function (m) { return '<div class="mrow prow"><b>' + esc(m.name) + '</b><span class="pwhat">' + esc(m.what) + '</span><span class="tag coverage">Figures withheld</span></div>'; }).join("") + "</section>";
  }

  function library() {
    var box = document.getElementById("view"), tabs = document.querySelectorAll("#tabs a"), lastWidth = window.innerWidth, timer;
    function render() {
      var s = readState();
      tabs.forEach(function (t) { t.setAttribute("aria-current", t.dataset.view === s.view ? "true" : "false"); t.setAttribute("href", address(s, { view: t.dataset.view })); });
      hideTip();
      ({ measure: viewMeasure, country: viewCountry, pair: viewPair, all: viewAll })[s.view](box, s);
    }
    window.addEventListener("hashchange", render);
    window.addEventListener("resize", function () {          /* charts are drawn at the width of their box: draw again when it changes */
      clearTimeout(timer);
      timer = setTimeout(function () { if (window.innerWidth !== lastWidth) { lastWidth = window.innerWidth; render(); } }, 150);
    });
    render();
  }

  /* ---------- the map of the dashboards: boxes and arrows from the catalogue, drawn for the width at hand ---------- */
  var GLYPH = { open: '<circle cx="6" cy="6" r="4.4" fill="none" stroke="#0d6b33" stroke-width="1.7"/>', stjude: '<rect x="1.6" y="1.6" width="8.8" height="8.8" fill="#002856"/>',
    team: '<rect x="2" y="5.2" width="8" height="5.8" fill="#c10f3a"/><path d="M3.8 5.2V3.6a2.2 2.2 0 0 1 4.4 0v1.6" fill="none" stroke="#c10f3a" stroke-width="1.5"/>' };
  var ACCESSWORD = { open: "Open to all", stjude: "St. Jude website", team: "Team only" }, ACCESSFULL = { open: "Open to all", stjude: "On a St. Jude website; a sign-in may be needed", team: "Team only, by invitation" };
  function wrapWords(text, most) {
    var lines = [], line = "";
    text.split(" ").forEach(function (w) { if (line && (line + " " + w).length > most) { lines.push(line); line = w; } else line = line ? line + " " + w : w; });
    if (line) lines.push(line);
    return lines;
  }
  function ecosystem() {
    var box = document.getElementById("eco"), panel = document.getElementById("ecopanel"), follow = document.getElementById("ecofollow"), wrap = document.getElementById("ecowrap"), MAP = O.map, things = {}, byId = {}, picked = "", held = 0, lastW = 0, timer, steps = [], FOLLOW = follow ? follow.textContent : "";
    O.studies.concat(O.resources).forEach(function (s) { things[s.id] = s; });
    MAP.nodes.forEach(function (n) { byId[n.id] = n; });
    var loopLinks = [1, 2, 3].map(function (s) { return MAP.links.filter(function (k) { return k.loop === s; })[0]; });
    function thing(n) { return n.ref ? things[n.ref] : { id: "", name: n.label, kind: n.kind, one_line: n.text, access: n.access, url: n.href, state: "" }; }
    function stacked() { return getComputedStyle(wrap).gridTemplateColumns.split(" ").length < 2; }      /* the panel is under the map, not beside it */
    function draw() {
      var W = box.clientWidth, tall = W < 700, L = tall ? "tall" : "wide", VW = MAP.size[L][0], VH = MAP.size[L][1], geo = {}, out = "", ring = MAP.ring[L], cx = ring.c[0], cy = ring.c[1], R = ring.r;
      MAP.nodes.forEach(function (n) {
        var w = tall ? (n.tall_w || (n.big ? 160 : 150)) : (n.wide_w || (n.big ? 224 : 208)), fs = tall ? 13 : (n.big ? 18 : 16), lh = fs + 3, gs = tall ? 12.5 : 15, gh = gs + 3.5;
        var lines = n[L + "_lines"] || wrapWords(n.label, tall ? 18 : 20), gist = wrapWords(n.gist || "", Math.floor((w - (tall ? 20 : 26) - 17) / (gs * 0.5)));
        geo[n.id] = { x: n[L][0], y: n[L][1], w: w, h: (tall ? 9 : 11) + lh * lines.length + gh * gist.length + (tall ? 9 : 12), lines: lines, gist: gist, fs: fs, lh: lh, gs: gs, gh: gh };
        if (n.round) {          /* a dashboard of the loop is a round station on the ring: the circle then meets its rim squarely, wherever on the ring it stands */
          var rd = n.round[L];
          geo[n.id] = { x: n[L][0], y: n[L][1], r: rd.r, w: 2 * rd.r, h: 2 * rd.r, round: true, lines: rd.lines, gist: rd.gist, fs: fs, lh: lh, gs: gs, gh: gh };
        }
      });
      function anchor(id, side, off) {
        var g = geo[id], w = g.w / 2, h = g.h / 2;
        if (g.round) { var t = (side === "a" ? off : { l: 180, r: 0, t: -90, b: 90 }[side]) * Math.PI / 180; return [g.x + g.r * Math.cos(t), g.y + g.r * Math.sin(t), Math.cos(t), Math.sin(t)]; }          /* on a round station: the angle, in degrees, clockwise from the right */
        return side === "l" ? [g.x - w, g.y + off * h * 0.8, -1, 0] : side === "r" ? [g.x + w, g.y + off * h * 0.8, 1, 0] : side === "t" ? [g.x + off * w * 0.8, g.y - h, 0, -1] : [g.x + off * w * 0.8, g.y + h, 0, 1];
      }
      function inside(id, x, y, m) { var g = geo[id]; if (g.round) return Math.hypot(x - g.x, y - g.y) < g.r + m; return x > g.x - g.w / 2 - m && x < g.x + g.w / 2 + m && y > g.y - g.h / 2 - m && y < g.y + g.h / 2 + m; }
      function onRing(a, r) { return [cx + (r || R) * Math.cos(a), cy + (r || R) * Math.sin(a)]; }
      function pt(p) { return p[0].toFixed(1) + "," + p[1].toFixed(1); }
      out += "<defs>" + [["now", NAVY], ["planned", MUTED]].map(function (m) { return '<marker id="ah-' + m[0] + '" viewBox="0 0 10 10" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" refX="8.6" refY="5" orient="auto"><path d="M0,0.6L9.6,5L0,9.4z" fill="' + m[1] + '"/></marker>'; }).join("") + "</defs>";
      out += "@@LOOP@@";          /* the pale ground of the loop, drawn under the arrows: filled in below, once the arrows are known */
      var badges = "", island = [];
      MAP.links.forEach(function (k) {
        var path, label = "", head = "", lay = k[L] || {};
        if (k.loop && lay.route) {          /* a thick curve from the middle of one box's edge to the middle of the next box's edge, square to both edges */
          var lr = lay.route, la = anchor(k.from, lr[0], lr[1]), lb = anchor(k.to, lr[2], lr[3]), hl = tall ? 15 : 20, hw = tall ? 7.5 : 10,
            le = [lb[0] + lb[2] * hl, lb[1] + lb[3] * hl],          /* where the line ends and its head begins */
            ld = lr[4] || Math.max(22, Math.min(120, Math.hypot(le[0] - la[0], le[1] - la[1]) * 0.42)),
            c1 = [la[0] + la[2] * ld, la[1] + la[3] * ld], c2 = [le[0] + lb[2] * ld, le[1] + lb[3] * ld],
            lm = [(la[0] + 3 * c1[0] + 3 * c2[0] + le[0]) / 8, (la[1] + 3 * c1[1] + 3 * c2[1] + le[1]) / 8];
          path = "M" + pt(la) + "C" + pt(c1) + " " + pt(c2) + " " + pt(le);
          head = '<path class="head" d="M' + pt(lb) + "L" + pt([le[0] - lb[3] * hw, le[1] + lb[2] * hw]) + "L" + pt([le[0] + lb[3] * hw, le[1] - lb[2] * hw]) + 'Z"/>';
          badges += '<g class="badge" data-step="' + k.loop + '"><circle cx="' + lm[0].toFixed(1) + '" cy="' + lm[1].toFixed(1) + '" r="' + (tall ? 12 : 14) + '"/><text x="' + lm[0].toFixed(1) + '" y="' + (lm[1] + (tall ? 4.5 : 5.5)).toFixed(1) + '" font-size="' + (tall ? 13 : 15) + '" font-weight="700" text-anchor="middle" fill="#fff">' + k.loop + "</text></g>";
          island[k.loop - 1] = (k.loop === 1 ? "M" : "L") + pt(la) + "C" + pt(c1) + " " + pt(c2) + " " + pt(le) + "L" + pt(lb);
        } else if (k.loop) {            /* an arc of the ring, clockwise, from where it leaves one box to where its head touches the next */
          var a0 = Math.atan2(geo[k.from].y - cy, geo[k.from].x - cx), a1 = Math.atan2(geo[k.to].y - cy, geo[k.to].x - cx), step = Math.PI / 1440, s, e, p, len = tall ? 15 : 20, half = tall ? 7.5 : 10;
          if (a1 <= a0) a1 += 2 * Math.PI;
          for (s = a0; s < a1; s += step) { p = onRing(s); if (!inside(k.from, p[0], p[1], -2.5)) break; }          /* the line starts a hair inside the station, which is drawn over it: no gap at the rim */
          for (e = s; e < a1; e += step) { p = onRing(e); if (inside(k.to, p[0], p[1], 1)) break; }
          var base = e - len / R, mid = onRing((s + base) / 2);
          path = "M" + pt(onRing(s)) + "A" + R + "," + R + " 0 " + (base - s > Math.PI ? 1 : 0) + " 1 " + pt(onRing(base + 0.01));
          head = '<path class="head" d="M' + pt(onRing(e)) + "L" + pt(onRing(base, R + half)) + "L" + pt(onRing(base, R - half)) + 'Z"/>';
          badges += '<g class="badge" data-step="' + k.loop + '"><circle cx="' + mid[0].toFixed(1) + '" cy="' + mid[1].toFixed(1) + '" r="' + (tall ? 12 : 14) + '"/><text x="' + mid[0].toFixed(1) + '" y="' + (mid[1] + (tall ? 4.5 : 5.5)).toFixed(1) + '" font-size="' + (tall ? 13 : 15) + '" font-weight="700" text-anchor="middle" fill="#fff">' + k.loop + "</text></g>";
        } else {
          var r = lay.route, a = anchor(k.from, r[0], r[1]), b = anchor(k.to, r[2], r[3]), dist = Math.hypot(b[0] - a[0], b[1] - a[1]), d = r[4] || Math.max(22, Math.min(120, dist * 0.42));
          path = "M" + pt(a) + "C" + (a[0] + a[2] * d).toFixed(1) + "," + (a[1] + a[3] * d).toFixed(1) + " " + (b[0] + b[2] * d).toFixed(1) + "," + (b[1] + b[3] * d).toFixed(1) + " " + pt(b);
          if (lay.via) {         /* a line that has to go round the other boxes: straight runs through the points given, with rounded corners */
            var pts = [a].concat(lay.via, [b]), rad = 9;
            path = "M" + pt(a);
            pts.slice(1, -1).forEach(function (c, i) {
              var p0 = pts[i], p1 = pts[i + 2], l0 = Math.hypot(c[0] - p0[0], c[1] - p0[1]), l1 = Math.hypot(p1[0] - c[0], p1[1] - c[1]), r0 = Math.min(rad, l0 / 2), r1 = Math.min(rad, l1 / 2);
              path += "L" + pt([c[0] - (c[0] - p0[0]) / l0 * r0, c[1] - (c[1] - p0[1]) / l0 * r0]) + "Q" + pt(c) + " " + pt([c[0] + (p1[0] - c[0]) / l1 * r1, c[1] + (p1[1] - c[1]) / l1 * r1]);
            });
            path += "L" + pt(b);
            (lay.ticks || []).forEach(function (c) { head += '<path class="tick" d="M' + (c[0] - 5) + "," + (c[1] - 4) + "L" + c[0] + "," + (c[1] + 5) + "L" + (c[0] + 5) + "," + (c[1] - 4) + 'Z"/>'; });
          }
        }
        if (lay.at) label = (lay.lines || [k.label]).map(function (line, i) { return '<text x="' + lay.at[0] + '" y="' + (lay.at[1] + i * (tall ? 16 : 22)) + '" font-size="' + (lay.size || (tall ? 12.5 : k.loop ? 16 : 15)) + '" font-weight="' + (k.loop ? 700 : 600) + '" text-anchor="' + lay.at[2] + '"' + (lay.turn ? ' transform="rotate(' + lay.turn + " " + lay.at[0] + " " + lay.at[1] + ')"' : "") + ' fill="' + (k.state === "planned" ? MUTED : NAVY) + '">' + esc(line) + "</text>"; }).join("");
        out += '<g class="link ' + k.state + (k.loop ? " loop" : "") + (k.minor ? " minor" : "") + '" data-from="' + k.from + '" data-to="' + k.to + '"' + (k.loop ? ' data-step="' + k.loop + '"' : "") + "><title>" + esc(byId[k.from].label + " to " + byId[k.to].label + ": " + k.what) + '</title><path class="line"' + (k.loop ? "" : ' marker-end="url(#ah-' + k.state + ')"') + ' d="' + path + '"/>' + head + label + "</g>";
      });
      out = out.replace("@@LOOP@@", island[0] && island[1] && island[2] ? '<path class="disc" d="' + island.join("") + 'Z"/>' : '<circle class="disc" cx="' + cx + '" cy="' + cy + '" r="' + R + '"/>');
      out += badges + '<circle id="ecodot" r="7" cx="-20" cy="-20"/>';
      MAP.nodes.forEach(function (n) {
        var g = geo[n.id], x0 = g.x - g.w / 2, y0 = g.y - g.h / 2, th = thing(n), pad = tall ? 10 : 13;
        if (g.round) {
          var H = 15 + g.lh * g.lines.length + g.gh * g.gist.length, top = g.y - H / 2;
          out += '<g class="node round inloop" data-id="' + n.id + '" tabindex="0" role="button" aria-pressed="false" aria-label="' + esc(n.label + ". " + (ACCESSFULL[th.access] || "") + ". Choose to see what it takes and gives.") + '">' +
            '<circle class="box" cx="' + g.x + '" cy="' + g.y + '" r="' + g.r + '"/>' +
            '<g class="glyph" transform="translate(' + (g.x - 6).toFixed(1) + "," + (top - 1).toFixed(1) + ')">' + (GLYPH[th.access] || "") + "</g>" +
            g.lines.map(function (line, i) { return '<text class="name" text-anchor="middle" x="' + g.x + '" y="' + (top + 16 + g.fs * 0.82 + i * g.lh).toFixed(1) + '" font-size="' + g.fs + '" font-weight="700">' + esc(line) + "</text>"; }).join("") +
            g.gist.map(function (line, i) { return '<text class="acc" text-anchor="middle" x="' + g.x + '" y="' + (top + 17 + g.lh * g.lines.length + g.gs * 0.86 + i * g.gh).toFixed(1) + '" font-size="' + g.gs + '">' + esc(line) + "</text>"; }).join("") + "</g>";
          return;
        }
        out += '<g class="node' + (n.big ? " big" : "") + (n.ref ? "" : " data") + (MAP.loop.indexOf(n.id) >= 0 ? " inloop" : "") + '" data-id="' + n.id + '" tabindex="0" role="button" aria-pressed="false" aria-label="' + esc(n.label + ". " + (ACCESSFULL[th.access] || "") + ". Choose to see what it takes and gives.") + '">' +
          '<rect class="box" x="' + x0.toFixed(1) + '" y="' + y0.toFixed(1) + '" width="' + g.w + '" height="' + g.h.toFixed(1) + '" rx="5"/>' +
          g.lines.map(function (line, i) { return '<text class="name" x="' + (x0 + pad).toFixed(1) + '" y="' + (y0 + (tall ? 9 : 11) + g.fs * 0.82 + i * g.lh).toFixed(1) + '" font-size="' + g.fs + '" font-weight="700">' + esc(line) + "</text>"; }).join("") +
          g.gist.map(function (line, i) { return '<text class="acc" x="' + (x0 + pad + 17).toFixed(1) + '" y="' + (y0 + (tall ? 9 : 11) + g.lh * g.lines.length + g.gs * 0.86 + i * g.gh).toFixed(1) + '" font-size="' + g.gs + '">' + esc(line) + "</text>"; }).join("") +
          '<g class="glyph" transform="translate(' + (x0 + pad).toFixed(1) + "," + (y0 + (tall ? 9 : 11) + g.lh * g.lines.length + g.gs * 0.86 - 10).toFixed(1) + ')">' + (GLYPH[th.access] || "") + "</g>" +
          (n.planned_note && !tall ? '<text class="pnote" x="' + (n.planned_above ? x0 + 2 : x0 + g.w + 12).toFixed(1) + '" y="' + (n.planned_above ? y0 - 9 : g.y + 5).toFixed(1) + '" font-size="14" font-weight="600">' + esc(n.planned_note) + "</text>" : "") + "</g>";
      });
      box.innerHTML = '<svg class="' + L + '" viewBox="0 0 ' + VW + " " + VH + '" font-family="inherit" role="group" aria-label="Map of ' + MAP.nodes.length + " dashboards and data sources, and " + MAP.links.length + ' arrows. The same links are in the list under the map.">' + out + "</svg>";
      box.querySelectorAll(".node").forEach(function (g) {
        var id = g.dataset.id;
        g.addEventListener("click", function (ev) { ev.stopPropagation(); select(id === picked ? "" : id, true); });
        g.addEventListener("keydown", function (ev) { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); select(id === picked ? "" : id, true); } });
      });
      box.querySelector("svg").addEventListener("click", function () { select("", true); });
      mark();
    }
    function mark(step) {
      var near = {}; if (picked) near[picked] = 1;
      MAP.links.forEach(function (k) { if (k.from === picked) near[k.to] = 1; if (k.to === picked) near[k.from] = 1; });
      if (step) { near = {}; near[loopLinks[step - 1].from] = 1; near[loopLinks[step - 1].to] = 1; }
      var some = !!picked || !!step;
      box.querySelectorAll(".node").forEach(function (g) { var id = g.dataset.id; g.classList.toggle("sel", id === picked && !step); g.classList.toggle("dim", some && !near[id]); g.setAttribute("aria-pressed", id === picked && !step ? "true" : "false"); });
      box.querySelectorAll(".link").forEach(function (g) { var on = step ? +g.dataset.step === step : (g.dataset.from === picked || g.dataset.to === picked); g.classList.toggle("on", some && on); g.classList.toggle("dim", some && !on); });
      box.querySelectorAll(".badge").forEach(function (g) { var k = loopLinks[+g.dataset.step - 1], on = step ? +g.dataset.step === step : (k.from === picked || k.to === picked); g.classList.toggle("dim", some && !on); g.classList.toggle("now", !!step && on); });
    }
    function flow(k, other, word) { return "<li><b>" + word + " " + esc(byId[other].label) + ":</b> " + keep(k.what) + (k.state === "planned" ? '<span class="plan">planned</span>' : "") + "</li>"; }
    function names(list, end) {
      if (!list.length) return "nothing on this map" + (end === "to" ? " yet" : "");
      return list.map(function (k) { return esc(byId[k[end]].label) + (k.state === "planned" ? ' <span class="plan">(planned)</span>' : ""); }).join(", ");
    }
    function keep(text) { return esc(text).replace(/CC-BRIDGE/g, '<span class="nb">CC-BRIDGE</span>'); }          /* a name with a hyphen is not broken at the hyphen */
    function short(name) { return name.length <= 16 ? '<span class="nb">' + esc(name) + "</span>" : esc(name); }          /* a short name is not broken over two lines */
    function loopList(now) {
      return '<ol class="looplist">' + loopLinks.map(function (k, i) { return '<li tabindex="0" role="button" aria-pressed="' + (now === i + 1 ? "true" : "false") + '"' + (now === i + 1 ? ' class="now"' : "") + '><span class="no">' + (i + 1) + '</span><span class="tx"><b>' + short(byId[k.from].label) + ' <span aria-hidden="true">\u2192</span><span class="sr"> to </span> ' + short(byId[k.to].label) + ":</b> " + keep(k.what) + '</span><span class="go" aria-hidden="true">\u203a</span></li>'; }).join("") + "</ol>";
    }
    function show(step) {
      var back = stacked() && picked && !step ? '<p class="backmap"><a href="#ecowrap">Back to the map</a></p>' : "";
      if (!picked || step) {
        sheet.hidden = true; document.body.style.paddingBottom = "";
        var planned = MAP.links.filter(function (k) { return k.state === "planned"; }).length;
        panel.innerHTML = '<span class="kind">Start here</span><h3>The loop</h3><p>Three dashboards hand their results on in a circle. Follow the numbers, or choose a step.</p>' + loopList(step) +
          '<p class="small ecofoot">Around the loop, the data library and the hospital surveys feed the models, CHEMO also gives them medicine prices, and ARIA Guide gives its treatment regimens to CHEMO and to the Hodgkin lymphoma model. Dotted lines are planned (' + planned + " of them).</p>";
        panel.querySelectorAll(".looplist li").forEach(function (li, i) {          /* a reader sets the pace: a step chosen here stays until another is chosen */
          li.addEventListener("click", function () { stop(); picked = ""; held = held === i + 1 ? 0 : i + 1; mark(held || undefined); show(held || undefined); });
          li.addEventListener("keydown", function (ev) { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); li.click(); } });
        });
        return;
      }
      var n = byId[picked], th = thing(n), takes = MAP.links.filter(function (k) { return k.to === picked; }), gives = MAP.links.filter(function (k) { return k.from === picked; }), acts = "";
      if (th.url) acts += '<a class="btn" href="' + esc(th.url) + '">' + (n.ref ? "Open" : "Open the data library") + "</a>";
      if (th.id) acts += '<a class="btn quiet" href="#' + th.id + '">Read more below</a>';
      panel.innerHTML = back + '<button class="ecoback" type="button">Back to the loop</button><span class="kind">' + esc(th.question || th.kind || n.kind) + "</span><h3>" + esc(th.name) + "</h3>" + (n.about ? '<p class="ecoabout">' + esc(n.about) + "</p>" : "") + '<div class="ecoaccess"><svg viewBox="0 0 12 12" aria-hidden="true">' + (GLYPH[th.access] || "") + "</svg><span>" + esc(ACCESSFULL[th.access] || "") + "</span></div>" + (th.state ? '<p class="ecostate">Status: ' + esc(th.state.charAt(0).toLowerCase() + th.state.slice(1)) + ".</p>" : "") + '<div class="acts">' + acts + "</div>" +
        '<dl class="ecosum"><dt>Takes from</dt><dd>' + names(takes, "from") + "</dd><dt>Gives to</dt><dd>" + names(gives, "to") + "</dd></dl>" +
        (takes.length ? "<h4>What it takes</h4><ul>" + takes.map(function (k) { return flow(k, k.from, "From"); }).join("") + "</ul>" : "") + (gives.length ? "<h4>What it gives</h4><ul>" + gives.map(function (k) { return flow(k, k.to, "To"); }).join("") + "</ul>" : "");
      panel.querySelector(".ecoback").addEventListener("click", function () { select("", true); });
      sheetFor(n, th, takes, gives);
    }
    var sheet = document.createElement("div");
    sheet.className = "ecosheet"; sheet.hidden = true; sheet.setAttribute("role", "region"); sheet.setAttribute("aria-label", "What was chosen on the map");
    document.body.appendChild(sheet);
    function sheetFor(n, th, takes, gives) {
      /* where the panel is under the map, the answer to a tap stands at the foot of the screen, beside the map */
      if (!stacked()) { sheet.hidden = true; document.body.style.paddingBottom = ""; return; }
      sheet.innerHTML = '<button class="x" type="button" aria-label="Close">Close</button><b class="nm">' + esc(th.name) + '</b><dl><dt>Takes from</dt><dd>' + names(takes, "from") + "</dd><dt>Gives to</dt><dd>" + names(gives, "to") + '</dd></dl><div class="acts">' +
        (th.url ? '<a class="btn" href="' + esc(th.url) + '">' + (n.ref ? (n.label.length <= 20 ? "Open " + esc(n.label) : "Open the dashboard") : "Open the data library") + "</a>" : "") + '<a class="btn quiet" href="#ecopanel">See the details</a></div>';
      sheet.hidden = false;
      document.body.style.paddingBottom = sheet.offsetHeight + "px";          /* so that the foot of the map can be scrolled clear of the strip */
      sheet.querySelector(".x").addEventListener("click", function () { select("", true); });
      sheet.querySelector('a[href="#ecopanel"]').addEventListener("click", function () { sheet.hidden = true; document.body.style.paddingBottom = ""; });
    }
    function reveal(smooth) {
      /* the strip at the foot of the screen must not lie on the box it answers for: the whole map if it fits above the strip, else the chosen box */
      var chosen = box.querySelector(".node.sel");
      if (!chosen || sheet.hidden || getComputedStyle(sheet).display === "none") return;
      var bar = document.querySelector("header.top"), up = bar && getComputedStyle(bar).position === "sticky" ? bar.offsetHeight : 0,          /* a header that stays at the top of the window hides what scrolls under it */
        free = window.innerHeight - sheet.offsetHeight, m = box.getBoundingClientRect(), g = chosen.getBoundingClientRect(), by = 0;
      if (m.height <= free - up - 12) { if (m.top < up || m.bottom > free) by = m.top - up - 6; }
      else if (m.top > up + 6 && g.bottom - (m.top - up - 6) <= free - 8) by = m.top - up - 6;          /* a short screen: the map to the top, where the chosen box stays in sight */
      else if (g.top < up + 8 || g.bottom > free - 8) by = g.top + g.height / 2 - (free + up) / 2;
      if (by) window.scrollBy({ top: by, behavior: smooth === true && !window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "auto" });
    }
    function select(id, fromUser) {
      stop(); held = 0;
      picked = byId[id] ? id : "";
      mark(); show(); reveal(fromUser);
      if (fromUser) history.replaceState(null, "", picked ? "#map=" + picked : location.pathname + location.search);
    }
    function stop() {
      steps.forEach(clearTimeout); steps = [];
      var dot = document.getElementById("ecodot"); if (dot) { dot.setAttribute("cx", -20); dot.setAttribute("cy", -20); }
      if (follow) { follow.textContent = FOLLOW; follow.setAttribute("aria-pressed", "false"); }
    }
    function followRound() {
      /* one number goes round the loop: each hand-over is lit in turn and named in the panel; a dot travels the arc unless the reader asked for less motion */
      if (steps.length) { stop(); mark(); show(); return; }
      stop(); picked = ""; held = 0; history.replaceState(null, "", location.pathname + location.search);
      var still = window.matchMedia("(prefers-reduced-motion: reduce)").matches, each = 2800, dot = document.getElementById("ecodot");
      follow.setAttribute("aria-pressed", "true");
      [1, 2, 3].forEach(function (s, i) {
        steps.push(setTimeout(function () {
          mark(s); show(s);
          follow.textContent = "Step " + s + " of 3 · Stop";
          var path = box.querySelector('.link[data-step="' + s + '"] path.line'), n = path.getTotalLength(), t0 = null;
          if (still) return;
          (function move(ts) {
            if (!steps.length) return;
            if (t0 === null) t0 = ts;
            var f = Math.min(1, (ts - t0) / (each - 600)), p = path.getPointAtLength(n * f);
            dot.setAttribute("cx", p.x); dot.setAttribute("cy", p.y);
            if (f < 1) requestAnimationFrame(move);
          })(performance.now());
        }, i * each));
      });
      steps.push(setTimeout(function () { stop(); mark(); show(); }, 3 * each + 400));
    }
    function fromHash(scroll) {
      var m = /^#map=([\w-]+)$/.exec(location.hash);
      if (m && byId[m[1]]) { select(m[1], false); if (scroll) wrap.scrollIntoView({ block: "start" }); }
    }
    draw(); show(); fromHash(false);
    window.addEventListener("load", reveal);
    lastW = window.innerWidth;
    if (follow) follow.addEventListener("click", followRound);
    var all = document.getElementById("ecoall");
    if (all) all.addEventListener("click", function () { document.getElementById("ecolist").open = true; });
    window.addEventListener("hashchange", function () { fromHash(true); });
    window.addEventListener("resize", function () { clearTimeout(timer); timer = setTimeout(function () { if (window.innerWidth !== lastW) { lastW = window.innerWidth; stop(); draw(); show(); } }, 150); });
  }

  /* ---------- start ---------- */
  if (page === "index") {
    var wheelEl = document.getElementById("wheel"), wheelMode = "share", wheelWidth = window.innerWidth, wheelTimer;
    wheel(wheelEl, wheelMode);
    document.querySelectorAll(".wheeltop .seg button").forEach(function (b) {
      b.addEventListener("click", function () {
        document.querySelectorAll(".wheeltop .seg button").forEach(function (o) { o.setAttribute("aria-pressed", o === b ? "true" : "false"); });
        wheelMode = b.dataset.shade; wheel(wheelEl, wheelMode);
      });
    });
    window.addEventListener("resize", function () {
      clearTimeout(wheelTimer);
      wheelTimer = setTimeout(function () { if (window.innerWidth !== wheelWidth) { wheelWidth = window.innerWidth; wheel(wheelEl, wheelMode); } }, 150);
    });
    var form = document.getElementById("find"), note = document.getElementById("findnote");
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var c = findCountry(document.getElementById("findbox").value);
      if (c) location.href = "data.html#view=country&c=" + c.iso;
      else note.textContent = "No country or territory of that name among the " + C.length + ". Try another spelling.";
    });
  }
  if (page === "studies") ecosystem();
  if (page === "sources") filters("topic", ".card", null, O.counts.datasets);
  if (page === "data") library();
})();
