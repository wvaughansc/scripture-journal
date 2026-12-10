/* Picks today's reading from readings.js and draws the page. */
(function () {
  "use strict";

  var readings = (window.READINGS || []).slice().sort(function (a, b) {
    return a.date.localeCompare(b.date);
  });

  function isoLocal(date) {
    var y = date.getFullYear();
    var m = String(date.getMonth() + 1).padStart(2, "0");
    var d = String(date.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + d;
  }

  function longDate(iso) {
    var parts = iso.split("-").map(Number);
    var date = new Date(parts[0], parts[1] - 1, parts[2]);
    return date.toLocaleDateString("en-GB", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    });
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function fill(id, text) {
    var node = document.getElementById(id);
    if (node) node.textContent = text || "";
  }

  function defList(id, items, keyName) {
    var list = document.getElementById(id);
    if (!list) return;
    list.textContent = "";
    (items || []).forEach(function (item) {
      var row = el("div");
      row.appendChild(el("dt", null, item.ref || item[keyName]));
      row.appendChild(el("dd", null, item.text));
      list.appendChild(row);
    });
  }

  function articleList(id, items) {
    var host = document.getElementById(id);
    if (!host) return;
    host.textContent = "";
    (items || []).forEach(function (item) {
      var block = el("div", id === "themes" ? "theme" : "reading");
      block.appendChild(el("h3", null, item.title));
      block.appendChild(el("p", null, item.text));
      host.appendChild(block);
    });
  }

  var todayIso = isoLocal(new Date());
  var current = readings.filter(function (r) {
    return r.date === todayIso;
  })[0];
  var isToday = Boolean(current);

  if (!current) {
    var past = readings.filter(function (r) {
      return r.date < todayIso;
    });
    current = past.length ? past[past.length - 1] : readings[readings.length - 1];
  }

  if (!current) {
    fill("argument", "No reading has been added yet.");
    return;
  }

  document.title = current.book + " " + current.chapter + " · Scripture Journal";

  var dateLabel = longDate(current.date);
  fill(
    "reading-date",
    isToday ? "The reading for " + dateLabel : "The most recent reading · " + dateLabel
  );
  fill("reading-title", current.book);
  fill("reading-numeral", current.numeral || String(current.chapter));
  fill(
    "reading-detail",
    "Chapter " + current.chapter + " · verses " + current.verses
  );

  var epigraph = document.getElementById("reading-epigraph");
  if (epigraph) {
    if (current.epigraph) {
      epigraph.textContent = "“" + current.epigraph + "”";
      epigraph.appendChild(document.createTextNode(" — "));
      var cite = el("cite", null, current.epigraphRef || "");
      cite.style.fontStyle = "normal";
      cite.style.fontSize = "0.85em";
      cite.style.letterSpacing = "0.08em";
      cite.style.color = "#8e2f20";
      epigraph.appendChild(cite);
    } else {
      epigraph.hidden = true;
    }
  }

  var runningRef = document.getElementById("running-ref");
  if (runningRef) {
    runningRef.textContent = current.book;
    runningRef.appendChild(document.createElement("br"));
    runningRef.appendChild(
      document.createTextNode(current.numeral || String(current.chapter))
    );
  }

  fill("argument", current.argument);
  fill("context", current.context);
  articleList("themes", current.themes);
  defList("connections", current.connections, "ref");
  defList("versenotes", current.verseNotes, "ref");
  articleList("readings", current.readings);
  fill("colophon", current.colophon);
})();
