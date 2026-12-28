"""Download the Microsoft Fluent Emoji 3D images (MIT licence) that Fitnie's code uses and save them
as small square WebP stickers in src/stickers/<slug>.webp.

The list of slugs is read from the app's own source (stk('...'), st: '...', the food table, the
sticker rules, AVATARS, FEELS), so re-running after a code change fetches only what is new.

usage: python -I tools/fetch_emoji.py <tree.json> [src_dir]
  tree.json = output of  gh api "repos/microsoft/fluentui-emoji/git/trees/main?recursive=1"
  src_dir   = Fitnie/src (default: ../src next to this script)
"""
import io, json, os, re, sys, time, urllib.parse, urllib.request
from PIL import Image

sys.stdout.reconfigure(encoding="utf-8")
SIZE = 160

CATS = "rice|noodle|curry|side|salad|street|snack|fruit|drink|conv|fast|basic"
PATTERNS = [
    r"stk\(\s*'([a-z0-9_]+)'",                       # stk('name')
    r"\bst:\s*'([a-z0-9_]+)'",                        # { st: 'name' }
    r"'([a-z0-9_]+)',\s*'(?:" + CATS + r")'\s*\]",     # food rows [..., 'emoji', 'cat']
    r"/[a-z]*,\s*'([a-z0-9_]+)'\]",                    # [/regex/i, 'name']
]
EXTRA = ["fork_and_knife_with_plate"]  # guessSticker's fallback
SIZE_CLASSES = {"sm", "xl", "big", "tiny", "lg"}
LISTS = [r"AVATARS\s*=\s*\[(.*?)\];", r"FEELS\s*=\s*\[(.*?)\];"]


def slug(name):
    return re.sub(r"[^a-z0-9]+", "_", name.lower()).strip("_")


def used_slugs(src):
    """-> (names that must exist, names that count only if Fluent has them)"""
    out, loose = set(EXTRA), set()
    for root, _, files in os.walk(os.path.join(src, "js")):
        for fn in files:
            if not fn.endswith(".js"):
                continue
            text = open(os.path.join(root, fn), encoding="utf-8").read()
            for pat in PATTERNS:
                out.update(re.findall(pat, text))
            # names inside any stk(...) call, e.g. stk(x ? 'a_b' : 'c_d', 'sm') - minus size classes
            for args in re.findall(r"stk\(([^()]*)\)", text):
                loose.update(n for n in re.findall(r"'([a-z0-9_]+)'", args) if n not in SIZE_CLASSES)
            for pat in LISTS:
                for block in re.findall(pat, text, re.S):
                    # AVATARS: every string; FEELS: first string of each pair
                    if "[[" in block or block.strip().startswith("["):
                        out.update(re.findall(r"\[\s*'([a-z0-9_]+)'", block))
                    else:
                        out.update(re.findall(r"'([a-z0-9_]+)'", block))
    return out, loose


def main(tree_path, src):
    tree = json.load(open(tree_path, encoding="utf-8"))["tree"]
    by_slug = {}
    for t in tree:
        p = t["path"]
        if not (p.endswith("_3d.png") or p.endswith("_3d_default.png")):
            continue
        s = slug(p.split("/")[1])
        # plain 3D file first, else the Default skin-tone variant
        if s not in by_slug or p.endswith("_3d.png") or "/Default/" in p:
            by_slug[s] = p
    strict, loose = used_slugs(src)
    want = sorted(strict | {n for n in loose if n in by_slug})
    out_dir = os.path.join(src, "stickers")
    os.makedirs(out_dir, exist_ok=True)
    missing, fetched, total = [], 0, 0
    for s in want:
        dst = os.path.join(out_dir, s + ".webp")
        if not os.path.exists(dst):
            p = by_slug.get(s)
            if not p:
                missing.append(s)
                continue
            url = "https://raw.githubusercontent.com/microsoft/fluentui-emoji/main/" + urllib.parse.quote(p)
            for attempt in range(3):
                try:
                    data = urllib.request.urlopen(url, timeout=30).read()
                    break
                except Exception as e:  # network hiccup: try again
                    print("retry", s, e)
                    time.sleep(2)
            else:
                missing.append(s + " (download)")
                continue
            im = Image.open(io.BytesIO(data)).convert("RGBA")
            bbox = im.getchannel("A").getbbox()
            if bbox:
                im = im.crop(bbox)
            side = max(im.size)
            canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
            canvas.paste(im, ((side - im.size[0]) // 2, (side - im.size[1]) // 2))
            canvas.resize((SIZE, SIZE), Image.LANCZOS).save(dst, "WEBP", quality=84, method=6)
            fetched += 1
        total += os.path.getsize(dst)
    print(f"used: {len(want)} · new: {fetched} · folder KB: {total // 1024}")
    print("missing:", missing)
    return 1 if missing else 0


if __name__ == "__main__":
    here = os.path.dirname(os.path.abspath(__file__))
    tree = sys.argv[1]
    src = sys.argv[2] if len(sys.argv) > 2 else os.path.join(here, "..", "src")
    sys.exit(main(tree, os.path.abspath(src)))
