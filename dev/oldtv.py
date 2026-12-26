"""Makes a copy of the app for old Samsung TVs (2017, Tizen 3.0, Chromium 47).

Run:  python3 -I dev/oldtv.py <empty-folder>     then open the folder through any web server to look at it
      ./deploy.sh --old-tv weathernet-1000       makes the copy, signs it and installs it on the TV

Those TVs don't know CSS variables, `gap` in flex boxes, or grid. The copy looks the same without them:
- a stylesheet for each theme (style-green.css ...) with the colours written out; compat.js picks the
  theme's sheets and answers getPropertyValue('--ink') from a table;
- `gap` becomes margins between the children; the grids become wrapping flex boxes;
- config.xml asks for Tizen 3.0.
The app itself (weathernet-1000/) is never changed. A grid this script doesn't know stops the build: add it
to GRIDS, or to the special cases in `grid()`. Standard library only.
"""
import json, os, re, shutil, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(ROOT, "weathernet-1000")
THEMES = ["red", "classic", "green", "yellow", "unity", "imperium"]
# grids of equal columns: selector -> columns
GRIDS = {".pl-kb": 11, ".view-met.full .met-week": 7, ".lv-grid": 4, ".view-fm.full .fm-lists": 2, ".bt-stats": 2}
# `parent > * + *` is as strong as one class and comes later, so it beats these children's own margins
EXTRA = """.lv-side > * + .lv-head { margin-top: 16px; }
.fm-lists div[data-id] > * + i { margin-left: auto; }
.pl-list .row > .ps { padding-left: 24px; }
"""
problems = []


# ---------- a small CSS reader: rules, at-rules and declarations; strings and brackets are kept whole ----------
class Rule:
    def __init__(self, sel, kids):
        self.sel, self.kids = sel, kids  # kids: [property, value] pairs, or the rules inside an at-rule

    @property
    def sels(self):
        return [s.strip() for s in split(self.sel)]

    @property
    def nested(self):
        return bool(self.kids) and isinstance(self.kids[0], Rule)

    def get(self, prop):  # the last one wins, as in the browser
        return next((d for d in reversed(self.kids) if d[0] == prop), None)


def split(text, sep=","):
    out, depth, quote, cur = [], 0, "", ""
    for i, c in enumerate(text):
        if quote:
            if c == quote and text[i - 1] != "\\":
                quote = ""
        elif c in "\"'":
            quote = c
        elif c in "([":
            depth += 1
        elif c in ")]":
            depth -= 1
        if c == sep and not depth and not quote:
            out.append(cur)
            cur = ""
        else:
            cur += c
    return out + [cur]


def parse(text):
    text, pos = re.sub(r"/\*.*?\*/", "", text, flags=re.S), 0

    def block(inner):
        nonlocal pos
        kids, cur, depth, quote = [], "", 0, ""
        while pos < len(text):
            c = text[pos]
            pos += 1
            if quote:
                cur += c
                if c == "\\":
                    cur += text[pos]
                    pos += 1
                elif c == quote:
                    quote = ""
            elif c in "\"'":
                quote = c
                cur += c
            elif c in "()":
                depth += 1 if c == "(" else -1
                cur += c
            elif depth:
                cur += c
            elif c == "{":
                kids.append(Rule(re.sub(r"\s+", " ", cur).strip(), block(True)))
                cur = ""
            elif c in ";}":
                if cur.strip():
                    if ":" not in cur or cur.strip().startswith("@"):
                        raise SystemExit("oldtv.py can't read this CSS: " + cur.strip()[:120])
                    prop, value = cur.split(":", 1)
                    kids.append([prop.strip(), value.strip()])
                cur = ""
                if c == "}":
                    if not inner:
                        raise SystemExit("oldtv.py: one } too many in the CSS")
                    return kids
            else:
                cur += c
        if inner or cur.strip():
            raise SystemExit("oldtv.py: the CSS ends in the middle of a rule")
        return kids

    return block(False)


def write(rules):
    return "".join(
        f"{r.sel} {{\n{write(r.kids)}}}\n" if r.nested else f"{r.sel} {{ {' '.join(p + ': ' + v + ';' for p, v in r.kids)} }}\n"
        for r in rules)


def walk(rules):  # every style rule, also inside @media; not keyframe steps or @font-face
    for r in rules:
        if not r.sel.startswith("@"):
            yield r
        elif r.nested and "keyframes" not in r.sel:
            yield from walk(r.kids)


def read(name):
    with open(os.path.join(APP, name), encoding="utf-8") as f:
        return f.read()


# ---------- values ----------
def resolve(value, table):
    for _ in range(300):
        i = value.find("var(")
        if i < 0:
            return value
        depth, j = 0, i + 3
        while True:
            depth += {"(": 1, ")": -1}.get(value[j], 0)
            if not depth:
                break
            j += 1
        name, *fallback = split(value[i + 4:j])
        name = name.strip()
        if name not in table and not fallback:
            problems.append("no value for " + name)
        value = value[:i] + table.get(name, ",".join(fallback).strip()) + value[j + 1:]
    raise SystemExit("oldtv.py: a CSS variable that points at itself: " + value[:120])


STOPS = re.compile(r"(rgba?\([^()]*\)|#[0-9a-fA-F]{3,8}|transparent)\s+(-?[\d.]+(?:px|%)?)\s+(-?[\d.]+(?:px|%)?)(?=\s*[,)])")


def old_colours(value):  # "colour 0 12px" is two stops there, and #rrggbbaa is unknown
    value = STOPS.sub(r"\1 \2, \1 \3", value)
    return re.sub(r"#([0-9a-fA-F]{8})\b", lambda m: "rgba(%d, %d, %d, %.3f)" % (
        int(m[1][:2], 16), int(m[1][2:4], 16), int(m[1][4:6], 16), int(m[1][6:], 16) / 255), value)


def theme_table(theme):
    table = {}
    for name, own in (("style.css", (":root", ":root.theme-" + theme)), ("boot.css", ("#boot", f".theme-{theme} #boot"))):
        for r in walk(parse(read(name))):
            if any(s in own for s in r.sels):
                table.update((p, v) for p, v in r.kids if p.startswith("--"))
    return {p: resolve(v, table) for p, v in table.items()}


# ---------- layout ----------
def under(sel, tail):
    return ", ".join(s.strip() + tail for s in split(sel))


def grid(r, file):  # changes the rule, returns the rules its children need
    gap = (r.get("gap") or ["", "0px"])[1].split(" ")
    row, col, sel, show = gap[0], gap[-1], r.sel, r.get("display")
    r.kids = [d for d in r.kids if d[0] != "gap" and not d[0].startswith("grid-")]
    show[1] = "flex"
    if sel in GRIDS:
        n = GRIDS[sel]
        r.kids.append(["flex-wrap", "wrap"])
        return (f"{under(sel, ' > *')} {{ box-sizing: border-box; width: calc((100% - {n - 1} * {col}) / {n} - .01px); margin-left: {col}; }}"
                f"{under(sel, f' > *:nth-child({n}n+1)')} {{ margin-left: 0; }}"
                f"{under(sel, f' > *:nth-child(n+{n + 1})')} {{ margin-top: {row}; }}")
    if sel == ".bt-subs":
        show[1] = "block"
        return f".bt-subs > * + * {{ margin-top: {row}; }}"
    if sel == ".bt-subs li":
        r.kids += [["flex-wrap", "wrap"], ["justify-content", "space-between"]]
        return f".bt-subs li .bt-bar {{ width: 100%; margin-top: {row}; }}"
    if sel == ".bt-main":  # columns of 1fr 1.7fr 1fr
        r.kids.append(["flex", "1 1 0%"])
        one = f"(100% - 2 * {col}) / 3.7"
        return (f".bt-main > * {{ flex: none; width: calc({one}); }} .bt-main > .bt-stage {{ width: calc({one} * 1.7); }}"
                f".bt-main > * + * {{ margin-left: {col}; }}")
    if sel == ".bt-app":  # the middle row takes the room that is left
        r.kids.append(["flex-direction", "column"])
        return ""
    problems.append(f"{file}: a grid this script doesn't know: {sel}")
    return ""


def convert(file, theme, table):
    rules, ways = parse(read(file)), {}
    for r in walk(rules):
        if r.get("flex-direction"):
            ways.update((s, r.get("flex-direction")[1]) for s in r.sels)

    def value(v):
        return old_colours(resolve(v, table))

    def mine(sel):
        t = re.search(r"\.theme-([a-z]+)", sel)
        return not t or t[1] == theme or ":not(.theme" in sel

    def level(rules):
        out = []
        for r in rules:
            if r.nested:
                if "keyframes" in r.sel:
                    for step in r.kids:
                        step.kids = [[p, value(v)] for p, v in step.kids]
                else:
                    r.kids = level(r.kids)
                out.append(r)
                continue
            keep = [s for s in r.sels if mine(s)]
            r.kids = [[p, value(v)] for p, v in r.kids if not p.startswith("--")] if keep else []
            if not r.kids:
                continue
            if len(keep) < len(r.sels):
                r.sel = ", ".join(keep)
            after = ""
            if (r.get("display") or ["", ""])[1] == "grid":
                after = grid(r, file)
            elif r.get("gap"):
                gap = r.get("gap")[1].split(" ")[0]
                way = (r.get("flex-direction") or ["", ""])[1] or next((ways[s] for s in r.sels if s in ways), "row")
                r.kids = [d for d in r.kids if d[0] != "gap"]
                if r.sel == ".pl-list .row":  # its ::before is a child too
                    after = f".pl-list .row > :first-child {{ margin-left: {gap}; }}"
                side = "margin-left: 0; margin-top" if way == "column" else "margin-left"
                after += f"{under(r.sel, ' > * + *')} {{ {side}: {gap}; }}"
            if r.kids:
                out.append(r)
            out += parse(after)
        return out

    text = write(level(rules)) + (EXTRA if file == "style.css" else "")
    if re.search(r"var\(|: grid;|[ {]gap:", text):
        problems.append(f"{file}, {theme}: something is left to convert")
    return text


COMPAT = """/* Written by dev/oldtv.py. Old TVs have no CSS variables: a stylesheet for each theme, and the theme's values
   for the scripts that read them (boot.js, cover.js, display.js, live/common.js). */
(function () {
  var V = %s;
  var root = document.documentElement, get = CSSStyleDeclaration.prototype.getPropertyValue;
  function theme() { var m = /theme-([a-z]+)/.exec(root.className); return m && V[m[1]] ? m[1] : 'red'; }
  var now = theme();
  CSSStyleDeclaration.prototype.getPropertyValue = function (n) { return n.slice(0, 2) === '--' ? V[now][n] || '' : get.call(this, n); };
  document.write('<link rel="stylesheet" id="ot-style" href="style-' + now + '.css"><link rel="stylesheet" id="ot-boot" href="boot-' + now + '.css">');
  new MutationObserver(function () {
    var t = theme();
    if (t === now) return;
    now = t;
    document.getElementById('ot-style').href = 'style-' + t + '.css';
    document.getElementById('ot-boot').href = 'boot-' + t + '.css';
  }).observe(root, { attributes: true, attributeFilter: ['class'] });
})();
"""


def swap(text, old, new, what):
    if text.count(old) != 1:
        problems.append(f"{what}: expected once, found {text.count(old)} times")
    return text.replace(old, new)


def build(out):
    if os.path.exists(out) and os.listdir(out):
        raise SystemExit(f"{out} is not empty")
    shutil.copytree(APP, out, dirs_exist_ok=True, ignore=shutil.ignore_patterns(".*", "style.css", "boot.css"))

    def save(name, text):
        with open(os.path.join(out, name), "w", encoding="utf-8") as f:
            f.write(text)

    inline = {}  # colours written on index.html's elements: a class for each, coloured in every theme's boot sheet

    def to_class(m):
        name = f"ot-{m[1]}{m[2][1:]}"
        inline[name] = (m[1], m[2])
        return f'class="{name}"'

    html = re.sub(r'style="([a-z-]+): var\((--[a-z0-9-]+)\)"', to_class, read("index.html"))
    if "var(" in re.sub(r"<!--.*?-->", "", html, flags=re.S):
        problems.append("index.html: a CSS variable is left")
    save("index.html", swap(html, '<link rel="stylesheet" href="style.css">\n<link rel="stylesheet" href="boot.css">',
                            '<script src="compat.js"></script>', "index.html's stylesheets"))

    tables = {t: theme_table(t) for t in THEMES}
    for t, table in tables.items():
        save(f"style-{t}.css", convert("style.css", t, table))
        save(f"boot-{t}.css", convert("boot.css", t, table) +
             "".join(f".{c} {{ {p}: {table[v]}; }}\n" for c, (p, v) in inline.items()))
    save("compat.js", COMPAT % json.dumps(tables, ensure_ascii=False))

    save("places.js", swap(read("places.js"), "style=\"grid-column: span ' + key.w + '\"",
                           "style=\"width: calc((100% - 80px) / 11 * ' + key.w + ' + ' + (key.w - 1) * 8 + 'px - .01px)\"",
                           "places.js, the keys' widths"))
    save("config.xml", swap(read("config.xml"), 'required_version="6.0"', 'required_version="3.0"', "config.xml's required_version"))
    if problems:
        raise SystemExit("Not converted:\n  " + "\n  ".join(dict.fromkeys(problems)))


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("usage: python3 -I dev/oldtv.py <empty-folder>")
    build(os.path.abspath(sys.argv[1]))
    print("Old-TV copy written to " + sys.argv[1])
