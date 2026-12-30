"""Exercise the deployed set, including coverage supplied by both base profiles."""
import re
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from scripts import build_ad_modules as builder


def lines(text, section):
    part = ""
    for raw in text.splitlines():
        line = raw.strip()
        if line.startswith("[") and line.endswith("]"):
            part = line[1:-1]
        elif part == section and line and not line.startswith(("#", ";", "//")):
            yield line


def domains(text):
    return [k for line in lines(text, "Rule") if (k := builder.rule_key(line))]


def hosts(text):
    return [h.strip() for l in lines(text, "MITM") if l.startswith("hostname")
            for h in l.split("%APPEND%")[1].split(",")]


def source(key):
    return (builder.ROOT / "modules" / (key + ".sgmodule")).read_text(encoding="utf-8")


class GroupTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.groups, cls.counts = builder.build()
        cls.deployed = dict(cls.groups)
        cls.deployed.update({k: source(k) for k in builder.STANDALONE})
        cls.members = [k for _, members in builder.GROUPS.values() for k in members]

    def test_layout_and_source_addresses(self):
        self.assertEqual(len(self.groups), 7)
        self.assertEqual(len(self.deployed), 13)
        self.assertEqual(len(set(self.members) | set(builder.STANDALONE)), 30)
        for key, text in self.deployed.items():
            path = "groups/" + key if key in self.groups else key
            self.assertTrue(text.startswith(f"#!url={builder.BASE}{path}.sgmodule\n"))
            self.assertEqual(text.count("#!url="), 1)
            self.assertNotRegex(text, r"(?mi)^(?!#).*?(?:kelee\.one|script\.hub|ca-p12\s*=)")
        for text in self.groups.values():
            self.assertNotRegex(text, r"(?mi)^(?:h2\s*=|\[General\]|#!arguments=)")
            self.assertEqual(text.count("[MITM]"), 1)
            self.assertEqual(text.count("hostname = %APPEND%"), 1)

    def test_preserve_all_non_domain_rules_and_per_group_hosts(self):
        for key, (_, members) in builder.GROUPS.items():
            inputs = [source(member) for member in members]
            actual = self.groups[key]
            for section in builder.SECTIONS:
                def rows(text):
                    return [line for line in lines(text, section)
                            if section != "Rule" or not builder.rule_key(line)]
                self.assertEqual(rows(actual), [l for part in inputs for l in rows(part)], key)
            self.assertEqual(hosts(actual), list(dict.fromkeys(h for part in inputs for h in hosts(part))))
            tags = [s.split("=", 1)[0].strip() for s in lines(actual, "Script")]
            self.assertEqual(len(tags), len(set(tags)))
        self.assertIn("-i.vip.iqiyi.com, *.iqiyi.com", self.groups["Media"])
        self.assertIn("DOMAIN,api.iqiyi.com,DIRECT", self.groups["Media"])
        self.assertIn("h2 = true", self.deployed["experimental/RedNote-H2"])

    def test_no_missing_or_new_blocks_in_either_profile(self):
        old = [r for name in self.members + list(builder.STANDALONE) for r in domains(source(name))]
        new = [r for text in self.deployed.values() for r in domains(text)]
        self.assertEqual(len(new), len(set(new)))
        self.assertLessEqual(set(new), set(old))
        self.assertEqual(len(old) - len(new), sum(self.counts.values()))
        for rule in new:
            self.assertFalse(builder.covered(rule, set(new) - {rule}), rule)
        for config in builder.CONFIGS:
            # Independently check label boundaries and the direction of suffix coverage.
            common = builder.blocked((builder.ROOT / config).read_text(encoding="utf-8"))
            pool = common | set(domains(source("HTTPDNS"))) | set(new)
            suffixes = {host for kind, host in pool if kind == "DOMAIN-SUFFIX"}
            for kind, host in old:
                if (kind, host) in pool:
                    continue
                parts = host.split(".")
                self.assertTrue(any(".".join(parts[i:]) in suffixes for i in range(len(parts))),
                                (config, kind, host))

    def test_selective_fallback_when_upstream_changes(self):
        with TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "modules").mkdir()
            (root / "modules/HTTPDNS.sgmodule").write_text("[Rule]\n")
            for p in builder.CONFIGS:
                (root / p).write_text("[Rule]\nDOMAIN-SUFFIX,example.org,REJECT\n")
            sources = {"sample": ({}, {"Rule": ["DOMAIN,ad.example.org,REJECT",
                                                "DOMAIN,notexample.org,REJECT"]})}
            key = ("DOMAIN", "ad.example.org")
            self.assertEqual(builder.exclusions(root, sources), {key: "both_configs"})
            p = root / builder.CONFIGS[0]
            p.write_text("[Rule]\nDOMAIN,other.org,REJECT\n")
            self.assertEqual(builder.exclusions(root, sources), {})
            p.write_text("[Rule]\nDOMAIN,ad.example.org,DIRECT\nDOMAIN-SUFFIX,example.org,REJECT\n"
                         "DOMAIN-SUFFIX,other.org,REJECT\n")
            self.assertEqual(builder.exclusions(root, sources), {})
        self.assertFalse(builder.covered(("DOMAIN-SUFFIX", "ads.example.org"),
                                         {("DOMAIN", "ads.example.org")}))

    def test_release_stability_and_reject_unsafe_sources(self):
        text = "#!url=example\n\n[Rule]\n"
        published = builder.versioned(text, "", "2026-12-30")
        self.assertEqual(builder.versioned(text, published, "2027-01-01"), published)
        self.assertIn("#!version=20261230.2", builder.versioned(text + "x", published, "2026-12-30"))
        for extra in ["[General]\nipv6 = true", "[MITM]\nh2 = true",
                      "#!arguments=foo:true", "[MITM]\nhostname = other.org"]:
            with self.assertRaises(ValueError):
                builder.parse_module(source("MiHome") + "\n" + extra, "MiHome")

    def test_endpoints_across_the_deployed_set(self):
        patterns = []
        for module, text in self.deployed.items():
            for section in ("Map Local", "Body Rewrite", "Script", "URL Rewrite"):
                for row in lines(text, section):
                    if section == "Script":
                        expr = row.split("pattern=", 1)[1].split(", script-path=", 1)[0]
                    else:
                        expr = row.split()[int(section == "Body Rewrite")]
                    patterns.append((module, section, re.compile(expr)))

        def matches(path):
            return [(m, s) for m, s, pat in patterns if pat.search("https://" + path)]

        idle = "acs.m.taobao.com/gw/mtop.taobao.idle."
        for tail in ("", "?a=b", "/1.0/"):
            self.assertEqual(matches(idle + "home.welcome" + tail), [("FleaMarket", "Script")])
        self.assertFalse(matches(idle + "item.detail/1.0/"))
        self.assertFalse(matches(idle + "home.welcomeExtra/1.0/"))
        self.assertEqual(matches("acs.m.taobao.com/gw/mtop.alibaba.advertisementservice.getadv/1.0/"),
                         [("Shopping", "Map Local")])
        mi = "home.mi.com/cgi-op/api/v{}/recommendation/banner"
        for tail in ("", "/", "?a=b", "/?a=b"):
            self.assertEqual(matches(mi.format(1) + tail), [("Tools", "Body Rewrite")])
            for n in (2, 10, 12):
                self.assertEqual(matches(mi.format(n) + tail), [("Common", "Map Local")])
        self.assertFalse(matches(mi.format(1) + "/extra"))
        self.assertFalse(matches("api.io.mi.com/app/home/device_list"))
        self.assertEqual(matches("api.pinduoduo.com/api/cappuccino/splash"), [("Common", "Map Local")])
        self.assertEqual(matches("api.pinduoduo.com/api/alexa/homepage/hub"), [("Shopping", "Body Rewrite")])
        self.assertEqual(matches("api.pinduoduo.com/api/ktt_gateway/activity/feeds/personal_home_page/"),
                         [("WeChat", "Script")])
        self.assertEqual(matches("mobile.12306.cn/otsmobile/app/mgs/mgw.htm"), [("Tools", "Script")])


if __name__ == "__main__":
    unittest.main()
