/* Picks the reading (from the plan, or a lookup) and draws the page. */
(function () {
  "use strict";

  var BOOKS = window.BOOKS || [];
  var NOTES = window.NOTES || {};
  var PLAN_KEY = "sj:plan";

  function $(id) {
    return document.getElementById(id);
  }

  function bookByName(name) {
    for (var i = 0; i < BOOKS.length; i++) {
      if (BOOKS[i].name.toLowerCase() === String(name).toLowerCase()) return BOOKS[i];
    }
    return null;
  }

  function pad(n) {
    return String(n).padStart(2, "0");
  }

  function todayISO(date) {
    var d = date || new Date();
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }

  function parseISO(iso) {
    var p = String(iso).split("-").map(Number);
    return new Date(p[0], p[1] - 1, p[2]);
  }

  function longDate(iso) {
    return parseISO(iso).toLocaleDateString("en-GB", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    });
  }

  /* ---------- the reading plan ---------- */

  function readPlan() {
    try {
      var raw = localStorage.getItem(PLAN_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function writePlan(plan) {
    try {
      localStorage.setItem(PLAN_KEY, JSON.stringify(plan));
    } catch (e) {
      /* ignore */
    }
  }

  function removePlan() {
    try {
      localStorage.removeItem(PLAN_KEY);
    } catch (e) {
      /* ignore */
    }
  }

  function planPosition(plan) {
    var book = bookByName(plan.book);
    if (!book) return null;
    var days = Math.round(
      (parseISO(todayISO()) - parseISO(plan.startDate)) / 86400000
    );
    if (days < 0) days = 0;
    var chapter = (plan.startChapter || 1) + days;
    return {
      book: book,
      chapter: Math.min(chapter, book.chapters),
      over: chapter > book.chapters,
      day: days + 1
    };
  }

  /* ---------- the reference in the address bar ---------- */

  function parseHash() {
    var raw = location.hash.replace(/^#/, "");
    if (!raw) return null;
    var text;
    try {
      text = decodeURIComponent(raw);
    } catch (e) {
      return null;
    }
    var m = text.match(/^(.+?)\s+(\d+)(?::(\d+(?:\s*-\s*\d+)?))?$/);
    if (!m) return null;
    var book = bookByName(m[1].trim());
    if (!book) return null;
    return {
      mode: "lookup",
      book: book.name,
      chapter: Math.min(Math.max(1, +m[2]), book.chapters),
      verses: m[3] ? m[3].replace(/\s+/g, "") : ""
    };
  }

  function setHash(view) {
    var ref = view.book + " " + view.chapter + (view.verses ? ":" + view.verses : "");
    var url = location.pathname + location.search + (view.mode === "lookup" ? "#" + encodeURIComponent(ref) : "");
    history.pushState(null, "", url);
  }

  /* ---------- choosing what to show ---------- */

  function currentView() {
    var fromHash = parseHash();
    if (fromHash) return fromHash;

    var plan = readPlan();
    if (plan) {
      var pos = planPosition(plan);
      if (pos) {
        return {
          mode: "plan",
          book: pos.book.name,
          chapter: pos.chapter,
          verses: "",
          plan: pos
        };
      }
    }

    var first = Object.keys(NOTES)[0];
    if (first) {
      var m = first.match(/^(.*)\s(\d+)$/);
      if (m) return { mode: "default", book: m[1], chapter: +m[2], verses: "" };
    }
    return { mode: "default", book: "Ezekiel", chapter: 18, verses: "" };
  }

  /* ---------- small builders ---------- */

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function fill(id, text) {
    var node = $(id);
    if (node) node.textContent = text || "";
  }

  function defList(id, items) {
    var list = $(id);
    if (!list) return;
    list.textContent = "";
    (items || []).forEach(function (item) {
      var row = el("div");
      row.appendChild(el("dt", null, item.ref));
      row.appendChild(el("dd", null, item.text));
      list.appendChild(row);
    });
  }

  function articleList(id, items) {
    var host = $(id);
    if (!host) return;
    host.textContent = "";
    (items || []).forEach(function (item) {
      var block = el("div", id === "themes" ? "theme" : "reading");
      block.appendChild(el("h3", null, item.title));
      block.appendChild(el("p", null, item.text));
      host.appendChild(block);
    });
  }

  var NOTE_SECTIONS = [
    "section-argument",
    "section-context",
    "section-themes",
    "section-connections",
    "section-verses",
    "section-readings"
  ];

  function showNotes(show) {
    NOTE_SECTIONS.forEach(function (id) {
      var node = $(id);
      if (node) node.hidden = !show;
    });
    var empty = $("section-empty");
    if (empty) empty.hidden = show;
  }

  /* ---------- fills in the book lists ---------- */

  function fillSelects() {
    [["plan-book", "Old"], ["lookup-book", "Old"]].forEach(function (pair) {
      var select = $(pair[0]);
      if (!select) return;
      select.textContent = "";
      var groups = { Old: el("optgroup"), New: el("optgroup") };
      groups.Old.label = "Old Testament";
      groups.New.label = "New Testament";
      BOOKS.forEach(function (book) {
        var option = el("option", null, book.name);
        option.value = book.name;
        groups[book.testament].appendChild(option);
      });
      select.appendChild(groups.Old);
      select.appendChild(groups.New);
    });
  }

  function syncSelects(view) {
    var plan = readPlan();
    if ($("plan-book")) $("plan-book").value = plan ? plan.book : view.book;
    if ($("lookup-book")) $("lookup-book").value = view.book;
    if ($("lookup-chapter") && document.activeElement !== $("lookup-chapter")) {
      $("lookup-chapter").value = view.chapter;
    }
  }

  /* ---------- the verse text ---------- */

  function verseRange(text) {
    var m = String(text || "").match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!m) return null;
    var a = +m[1];
    var b = m[2] ? +m[2] : a;
    if (b < a) {
      var t = a;
      a = b;
      b = t;
    }
    return { a: a, b: b };
  }

  function renderVerses(items, range, hideSubheads) {
    var host = $("verse-text");
    host.textContent = "";
    var paragraph = null;
    var shown = 0;

    function addTo(textNode) {
      if (!paragraph) paragraph = el("p", "versepara");
      paragraph.appendChild(textNode);
    }

    items.forEach(function (item) {
      if (item.type === "sub") {
        if (range || hideSubheads) return;
        if (paragraph) {
          host.appendChild(paragraph);
          paragraph = null;
        }
        host.appendChild(el("div", "subhead", item.text));
        return;
      }
      var n = +item.n;
      if (range && n && (n < range.a || n > range.b)) return;
      shown++;
      addTo(el("span", "vnum", item.n));
      var lines = item.text.split("\n");
      lines.forEach(function (line, index) {
        if (index) addTo(document.createElement("br"));
        addTo(document.createTextNode(index === lines.length - 1 ? line + " " : line));
      });
    });

    if (paragraph) host.appendChild(paragraph);
    return shown;
  }

  async function loadText(view) {
    var state = $("text-state");
    var host = $("verse-text");
    state.hidden = false;
    state.textContent = "The text is loading…";
    host.textContent = "";

    var data = await window.BibleText.getChapter(view.book, view.chapter);
    if (!data) {
      state.hidden = false;
      state.textContent = "";
      state.appendChild(
        document.createTextNode("The text could not be loaded. ")
      );
      var link = el("a", "link", "Read this chapter on BibleGateway");
      link.href =
        "https://www.biblegateway.com/passage/?search=" +
        encodeURIComponent(view.book + " " + view.chapter) +
        "&version=NLT";
      link.target = "_blank";
      link.rel = "noopener";
      state.appendChild(link);
      state.appendChild(document.createTextNode("."));
      fill("credit", "Scripture quotations are from the New Living Translation (NLT).");
      return;
    }

    state.hidden = true;
    var range = verseRange(view.verses);
    var hasNotes = Boolean(NOTES[view.book + " " + view.chapter]);
    var shown = renderVerses(data.items, range, hasNotes);
    fill("credit", data.credit);

    if (!NOTES[view.book + " " + view.chapter]) {
      var firstSub = data.items.filter(function (i) {
        return i.type === "sub";
      })[0];
      if (firstSub) fill("reading-subhead", firstSub.text);
    }

    if (shown) {
      var nums = data.items
        .filter(function (i) {
          return i.type !== "sub";
        })
        .map(function (i) {
          return +i.n;
        });
      var last = range ? range.b : Math.max.apply(null, nums);
      var first = range ? range.a : Math.min.apply(null, nums);
      fill(
        "reading-detail",
        "Chapter " + view.chapter + " · verses " + first + "–" + last
      );
    }
  }

  /* ---------- the notes ---------- */

  function renderNotes(view) {
    var key = view.book + " " + view.chapter;
    var note = NOTES[key];

    if (!note) {
      showNotes(false);
      fill("empty-note", "There are no study notes for " + bookLabel(view) + " yet.");
      var list = $("notelist");
      if (list) {
        list.textContent = "";
        Object.keys(NOTES).forEach(function (name, index) {
          if (index) list.appendChild(document.createTextNode(", "));
          var parts = name.match(/^(.*)\s(\d+)$/);
          var a = el("a", "link", name);
          a.href = "#" + encodeURIComponent(parts[1] + " " + parts[2]);
          list.appendChild(a);
        });
      }
      return;
    }

    showNotes(true);
    fill("argument", note.argument);
    fill("context", note.context);
    articleList("themes", note.themes);
    defList("connections", note.connections);
    defList("versenotes", note.verseNotes);
    articleList("readings", note.readings);
    fill("reading-subhead", note.heading || "");
  }

  function bookLabel(view) {
    return view.book + " " + view.chapter;
  }

  /* ---------- the whole page ---------- */

  async function render() {
    var view = currentView();
    var book = bookByName(view.book) || { name: view.book, chapters: 1 };

    document.title = bookLabel(view) + " · Scripture Journal";
    fill("reading-title", book.name);
    fill("reading-numeral", window.roman(view.chapter));
    fill("reading-detail", "Chapter " + view.chapter);
    fill("reading-subhead", "");

    if (view.mode === "plan") {
      fill("reading-date", "The reading for " + longDate(todayISO()));
      fill(
        "statusline",
        "Day " + view.plan.day + " of " + view.plan.book.name +
          (view.plan.over ? " · this plan is finished" : " · one chapter a day")
      );
    } else if (view.mode === "lookup") {
      fill("reading-date", "Looked up · " + longDate(todayISO()));
      var plan = readPlan();
      var status = $("statusline");
      status.textContent = "";
      if (plan) {
        var pos = planPosition(plan);
        if (pos) {
          status.appendChild(
            document.createTextNode(
              "Your plan is " + pos.book.name + ", chapter " + pos.chapter + ". "
            )
          );
        }
      }
      var back = el("button", "linkbutton", "Back to today’s reading");
      back.type = "button";
      back.addEventListener("click", function () {
        setHash({ mode: "plan" });
        render();
      });
      status.appendChild(back);
    } else {
      fill("reading-date", "The reading for " + longDate(todayISO()));
      fill("statusline", "No reading plan yet. Choose a book above to begin.");
    }

    syncSelects(view);
    renderNotes(view);
    await loadText(view);
  }

  /* ---------- events ---------- */

  fillSelects();

  $("plan-form").addEventListener("submit", function (event) {
    event.preventDefault();
    var name = $("plan-book").value;
    writePlan({ book: name, startDate: todayISO(), startChapter: 1 });
    history.pushState(null, "", location.pathname + location.search);
    render();
  });

  $("lookup-form").addEventListener("submit", function (event) {
    event.preventDefault();
    var name = $("lookup-book").value;
    var book = bookByName(name);
    var chapter = Math.min(
      Math.max(1, parseInt($("lookup-chapter").value, 10) || 1),
      book ? book.chapters : 1
    );
    var verses = $("lookup-verses").value.trim();
    var view = { mode: "lookup", book: name, chapter: chapter, verses: verses };
    setHash(view);
    render();
  });

  window.addEventListener("hashchange", render);
  window.addEventListener("popstate", render);

  render();
})();
