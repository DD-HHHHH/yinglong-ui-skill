import json, sqlite3, sys, unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"tools"))
import knowledge as kb

class Directory(unittest.TestCase):
    def test_categories_and_identity(self):
        meta=kb.read("knowledge/catalog.json")
        for ns,start,count in [("drafts","0:1",14),("components","750:23479",78)]:
            pages={p["page"]:p for p in meta[ns]}
            self.assertIn(start,pages)
            self.assertEqual(len(pages),count+1)
            self.assertTrue(all(p["category"] and (kb.ROOT/p["file"]).exists() for p in pages.values()))
            self.assertEqual(set(pages)-{"root"},{k.replace("-",":") for k in kb.read(kb.SOURCES[ns]+"/pages.json")})
        self.assertEqual(kb.read("knowledge/coverage.json")["newIDs"],1088)

    def test_media_and_versions(self):
        meta,parts=kb.revision()
        self.assertEqual(sum(len(p["remove"])for p in parts.values()),3189)
        media=meta['sources']['drafts']['assets']
        allowed=[i for i in media.values() if i.get("scope")=="owner-authorized-publication" and not i.get("thumbnailOf")]
        self.assertEqual(len(allowed),6)
        for item in allowed:
            self.assertEqual(kb.digest((kb.ROOT/item["path"]).read_bytes()),item["sha256"])
        for item in media.values():
            if item.get("scope")=="local-only":self.assertNotIn("path",item)

    @unittest.skipUnless(kb.DEFAULT.exists(),"requires knowledge.py build")
    def test_revision_and_master_expansion(self):
        with kb.contextlib.closing(sqlite3.connect(kb.DEFAULT)) as c:
            c.row_factory=sqlite3.Row
            for ns,n in (("drafts",14),("components",78)):
                self.assertEqual(len(kb.detail(c,ns,"0:0",True)["partitions"]),n)
            self.assertFalse(kb.search(c,ns="drafts",node="108840:372060"))
            old=kb.detail(c,"drafts","108840:372060",True,snapshot=True)
            self.assertEqual(len(old["nodes"]),905)
            page=kb.detail(c,"drafts","108840:373693",True)
            self.assertEqual(page["titleAtSnapshot"],"进度详情")
            self.assertEqual(page["title"],"数据挖掘")
            self.assertEqual(kb.where_used(c,"components","31407:125045")["count"],434)
            data=kb.include_masters(c,kb.detail(c,"drafts","108922:390940",True))
            self.assertGreater(len(data["expandedMasters"]),0)
            self.assertTrue(all(m["nodes"][0]["id"]==m["id"] for m in data["expandedMasters"]))

    @unittest.skipUnless(kb.DEFAULT.exists(),"requires knowledge.py build")
    def test_real_queries_after_reopen(self):
        with kb.contextlib.closing(sqlite3.connect(kb.DEFAULT)) as c:
            c.row_factory=sqlite3.Row
            self.assertEqual(len(kb.search(c,ns="drafts",title="数据挖掘",kind="FRAME",parent="108730:195846")),6)
            self.assertEqual(len(kb.detail(c,"drafts","108922:390940",True)["nodes"]),130)
            self.assertEqual(kb.search(c,title="番外设计-卡包",kind="CANVAS")[0]["id"],"108870:124080")
            self.assertTrue(kb.search(c,keyword="筛选器",category="06-form-input",kind="CANVAS"))
            button=kb.detail(c,"components","22709:33461",True)
            self.assertEqual(button["variantParent"],"22709:32356")
            self.assertIn("16:58",button["relatedStyles"])
            self.assertIn("22709:33389",button["transitions"])
            self.assertTrue(kb.search(c,ns="drafts",used_by="102745:96189"))
            self.assertEqual(len(kb.search(c,node="0:1")),2)
