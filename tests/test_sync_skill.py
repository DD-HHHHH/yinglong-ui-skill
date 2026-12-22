"""No network, no writes to the actual installation or user cache."""
import hashlib
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
import sync_skill as sync


class SyncTest(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        base = Path(tmp.name)
        self.root = base / "install"
        self.files = {p:p.encode() for p in sync.REQUIRED}
        self.head = "a"*40
        self.tree = "f"*40
        self.downloaded = []
        for name, data in self.files.items():
            f = self.root / name
            f.parent.mkdir(parents=True, exist_ok=True)
            f.write_bytes(data)
        p = patch.multiple(sync, ROOT=self.root, CACHE=base / "cache",
                           get_json=self.json, download=self.download, prepare=self.prepare)
        p.start()
        self.addCleanup(p.stop)

    def json(self, path):
        if path == "/commits/main":
            return {"sha":self.head, "commit":{"tree":{"sha":self.tree}}}
        self.assertEqual(path, "/git/trees/"+self.tree+"?recursive=1")
        return {"sha":self.tree, "truncated":False, "tree":[dict(
            path=k,type="blob",mode="100644",size=len(v),
            sha=hashlib.sha1(b"blob %d\0"%len(v)+v, usedforsecurity=False).hexdigest()
        ) for k,v in self.files.items()]}

    def download(self, head, name, dest, size):
        self.assertEqual(head, self.head)
        self.downloaded.append(name)
        dest.write_bytes(self.files[name])

    def prepare(self, root):
        (root/"node_modules").mkdir()
        (root/".private").mkdir()
        (root/".private/knowledge.sqlite").touch()

    def test_opt_in_and_pin(self):
        with patch.object(sync,"get_json",side_effect=AssertionError) as req:
            self.assertEqual(sync.resolve()["status"],"pinned")
            req.assert_not_called()
        self.assertEqual(sync.resolve("enable")["status"],"updated")
        self.assertEqual(sync.resolve()["status"],"current")
        with patch.object(sync,"get_json",side_effect=AssertionError) as req:
            self.assertEqual(sync.resolve("offline")["revision"],self.head)
            self.assertFalse(sync.resolve("disable")["auto_update"])
            self.assertEqual(sync.resolve()["revision"], self.head)
            self.assertEqual(Path(sync.resolve("local")["root"]),self.root)
            req.assert_not_called()

    def test_increment_and_revert(self):
        prev=sync.resolve("enable")
        self.head="b"*40
        self.files[sync.RULES]=b"updated"
        self.files["new.txt"]=b"new"
        new=sync.resolve()
        self.assertEqual(new["revision"],self.head)
        self.assertEqual(set(self.downloaded),{sync.RULES,"new.txt"})
        self.assertEqual(Path(new["rules"]).read_bytes(),b"updated")
        self.assertEqual(Path(prev["rules"]).read_bytes(),(self.root/sync.RULES).read_bytes())
        self.head=prev["revision"]
        self.assertEqual(sync.resolve()["status"],"cached")

    def test_fallback(self):
        prev=sync.resolve("enable")
        self.head="c"*40
        self.files["new"]=b"changed"
        for name,fn in (("download",lambda h,n,p,s:p.write_bytes(b"bad")),
                        ("prepare",lambda _: (_ for _ in ()).throw(RuntimeError("setup"))),
                        ("get_json",lambda _: (_ for _ in ()).throw(OSError("offline")))):
            with patch.object(sync,name,fn):
                result=sync.resolve()
                self.assertEqual(result["status"],"fallback")
                self.assertEqual(result["root"],prev["root"])
                self.assertFalse((sync.CACHE/self.head).exists())

    def test_paths_and_partial_responses(self):
        for name in ("../escape","C:/escape","a\\b","/.bad",".git/config","a/con.txt"):
            self.files[name]=b"bad"
            self.assertEqual(sync.resolve("enable")["status"],"fallback")
            del self.files[name]
        with patch.object(sync,"get_json",return_value={"truncated":True}):
            with self.assertRaises(ValueError):
                sync.manifest(self.tree)
