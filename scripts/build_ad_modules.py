#!/usr/bin/env python3
"""Build the seven Shadowrocket subscriptions from the individual app modules."""

import argparse
import re
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://raw.githubusercontent.com/wyih/Shadowrocket-ADBlock-Rules-Forever/tailscale/modules/"
CONFIGS = ("sr_direct_banad_tailscale.conf", "sr_top500_whitelist_ad_tailscale.conf")
GROUPS = {
    "Common": ("通用广告拦截", ("AdPlatforms", "AppAds")),
    "Shopping": ("电商购物去广告", ("JD", "Taobao", "Pinduoduo", "SMZDM")),
    "LocalLife": ("本地生活去广告", ("Hema", "Dingdong", "Dianping")),
    "Media": ("影音娱乐去广告", ("Iqiyi", "Youku", "TencentVideo", "MissEvan")),
    "Community": ("资讯社区去广告", ("Caixin", "RiskBird", "Douban", "Reddit", "Jump")),
    "Tools": ("出行与工具去广告", ("AutoHome", "Rail12306", "BaiduNetDisk", "MiHome")),
    "WeChat": ("微信去广告", ("WeChatMiniPrograms", "WeChatOfficialAccounts")),
}
STANDALONE = ("experimental/RedNote-H2", "Weibo", "Bilibili", "Amap", "FleaMarket", "NeteaseCloudMusic")
SECTIONS = ("Rule", "URL Rewrite", "Header Rewrite", "Body Rewrite", "Map Local", "Script")
DOMAIN = re.compile(r"(DOMAIN(?:-SUFFIX)?),([a-z0-9.-]+),REJECT", re.I)


def parse_module(text, key):
    """Only combine append-only hostname lists and explicitly supported sections."""
    rows = defaultdict(list)
    meta = {}
    section = None
    for line_no, raw in enumerate(text.splitlines(), 1):
        line = raw.strip()
        if line.startswith("#!") and "=" in line:
            k, v = line[2:].split("=", 1)
            meta[k] = v
        if not line or line.startswith(("#", ";", "//")):
            continue
        if line.startswith("[") and line.endswith("]"):
            section = line[1:-1]
            if section not in (*SECTIONS, "MITM"):
                raise ValueError(f"{key}:{line_no} unsafe section {section}")
        elif section == "MITM":
            m = re.fullmatch(r"hostname\s*=\s*%APPEND%\s+(.+)", line)
            if not m:
                raise ValueError(f"{key}:{line_no} global MITM setting")
            rows["MITM"].extend(h.strip() for h in m[1].split(",") if h.strip())
        elif section and "{{{" not in line:
            rows[section].append(line)
        else:
            raise ValueError(f"{key}:{line_no} unsupported entry")
    if "arguments" in meta or "arguments-desc" in meta or not rows["MITM"]:
        raise ValueError(f"{key} requires separate settings or has no MITM hosts")
    if meta.get("url") != BASE + key + ".sgmodule":
        raise ValueError(f"{key} unexpected source URL")
    return meta, rows


def blocked(text):
    """Consider only the leading block of unconditional domain denials."""
    result = set()
    exceptions = set()
    in_rules = False
    for raw in text.splitlines():
        line = raw.strip()
        if line.startswith("["):
            in_rules = line.lower() == "[rule]"
            continue
        if not in_rules or not line or line.startswith(("#", ";", "//")):
            continue
        m = DOMAIN.fullmatch(line)
        if m:
            key = m[1].upper(), m[2].lower()
            if not any(covered(key, {ex}) or covered(ex, {key}) for ex in exceptions):
                result.add(key)
        elif not result and line.upper().startswith(("DOMAIN,", "DOMAIN-SUFFIX,")):
            kind, host, *_ = line.split(",")
            exceptions.add((kind.upper(), host.lower()))
        elif not line.upper().startswith(("IP-CIDR,", "IP-CIDR6,")):
            break
    if not result:
        raise ValueError("Missing base domain rules")
    return result


def rule_key(line):
    m = DOMAIN.fullmatch(line)
    return (m[1].upper(), m[2].lower()) if m else None


def covering_keys(key):
    """DOMAIN is narrower than DOMAIN-SUFFIX, and suffixes stop at label boundaries."""
    kind, host = key
    if kind == "DOMAIN":
        yield key
    parts = host.split(".")
    for i in range(len(parts)):
        yield "DOMAIN-SUFFIX", ".".join(parts[i:])


def covered(key, rules):
    return any(item in rules for item in covering_keys(key))


def exclusions(root, sources):
    configs = [blocked((root / p).read_text(encoding="utf-8")) for p in CONFIGS]
    # A separately enabled network module owns HTTPDNS denials. Don't import its
    # IP rules, scripts, redirects, or any settings into an advertising module.
    httpdns = (root / "modules/HTTPDNS.sgmodule").read_text(encoding="utf-8")
    dns = {key for line in httpdns.splitlines() if (key := rule_key(line.strip()))}
    keys = {key for _, rows in sources.values() for line in rows["Rule"] if (key := rule_key(line))}
    reasons = {}
    for key in keys:
        if all(covered(key, config) for config in configs):
            reasons[key] = "both_configs"
        elif covered(key, dns):
            reasons[key] = "httpdns"
        elif any(k != key and k in keys for k in covering_keys(key)):
            reasons[key] = "parent"
    return reasons


def render(key, title, members, sources, omit, seen, counts):
    names, credit = [], []
    sections = defaultdict(list)
    hosts = {}
    script_names = set()
    for app in members:
        meta, rows = sources[app]
        label = meta["name"].replace("（独立版）", "").removesuffix("去广告")
        names.append(label)
        credit.append(f"# {app}.sgmodule  {meta.get('author', 'wyih')}")
        for host in rows["MITM"]:
            hosts.setdefault(host.lower(), host)
        for section in SECTIONS:
            chunk = []
            for line in rows[section]:
                domain = rule_key(line) if section == "Rule" else None
                if domain:
                    if domain in seen:
                        counts["duplicates"] += 1
                        continue
                    seen.add(domain)
                    if domain in omit:
                        counts[omit[domain]] += 1
                        continue
                if section == "Script":
                    name = line.partition("=")[0].strip()
                    if name in script_names or not re.search(r"script-path=https://", line):
                        raise ValueError(f"Check {key} script {name}")
                    script_names.add(name)
                chunk.append(line)
            if chunk:
                sections[section].extend([f"# {label}", *chunk])
    if any(h.lstrip("-") in hosts and "-" + h.lstrip("-") in hosts for h in hosts):
        raise ValueError(f"{key} conflicting host exclusions")
    dependencies = "主配置与 HTTPDNS" if key == "Common" else "主配置、通用广告拦截与 HTTPDNS"
    result = [
        f"#!url={BASE}groups/{key}.sgmodule",
        f"#!name={title}",
        "#!desc=" + "、".join(names) + f"。配合本仓库的{dependencies} 使用。",
        "#!author=wyih",
        "#!category=去广告",
        "#!homepage=https://github.com/wyih/Shadowrocket-ADBlock-Rules-Forever/tree/tailscale/modules",
        "", "# 由 scripts/build_ad_modules.py 生成。请修改对应的独立模块。", *credit,
    ]
    for section in SECTIONS:
        if sections[section]:
            result.extend(["", f"[{section}]", *sections[section]])
    result.extend(["", "[MITM]", "hostname = %APPEND% " + ", ".join(hosts.values())])
    return "\n".join(result) + "\n"


def versioned(body, previous, today):
    """Rebuilding the same inputs leaves the release and its timestamp untouched."""
    old = re.search(r"^#!date=(\d{4}-\d\d-\d\d)\n#!version=(\d{8})\.(\d+)\n", previous, re.M)
    if old and previous[:old.start()] + previous[old.end():] == body:
        return previous
    day = max(today, old[1]) if old else today
    index = int(old[3]) + 1 if old and old[1] == day else 1
    header = f"#!date={day}\n#!version={day.replace('-', '')}.{index}\n"
    return body.replace("\n\n", "\n" + header + "\n", 1)


def build(root=ROOT):
    members = [m for _, apps in GROUPS.values() for m in apps]
    if len(members) != len(set(members)) or set(members).intersection(STANDALONE):
        raise ValueError("An app belongs to more than one subscription")
    sources = {}
    for key in members:
        data = (root / "modules" / (key + ".sgmodule")).read_text(encoding="utf-8")
        sources[key] = parse_module(data, key)
    omit = exclusions(root, sources)
    today = datetime.now(timezone(timedelta(hours=8))).date().isoformat()
    outputs, seen, counts = {}, set(), Counter()
    for key, (title, apps) in GROUPS.items():
        body = render(key, title, apps, sources, omit, seen, counts)
        path = root / "modules" / "groups" / (key + ".sgmodule")
        old = path.read_text(encoding="utf-8") if path.exists() else ""
        outputs[key] = versioned(body, old, today)
    return outputs, counts


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Check without writing")
    args = parser.parse_args()
    outputs, counts = build()
    print("Redundant domain rules omitted:", dict(counts))
    stale = []
    for key, body in outputs.items():
        path = ROOT / "modules" / "groups" / (key + ".sgmodule")
        if not path.exists() or path.read_bytes() != body.encode():
            stale.append(path.name)
            if not args.check:
                path.parent.mkdir(exist_ok=True)
                path.write_bytes(body.encode())
    if stale and args.check:
        raise SystemExit(f"Run python3 scripts/build_ad_modules.py to update {stale}")
    print(f"Checked {len(outputs)} groups and kept {len(STANDALONE)} separate. Changed: {stale}")


if __name__ == "__main__":
    main()
