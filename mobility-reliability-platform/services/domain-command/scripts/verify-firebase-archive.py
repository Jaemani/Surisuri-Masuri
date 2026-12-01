"""Exercise the installed gcloud uploader, not just its file-list preview.

Run with the gcloud Python interpreter and SDK lib/third_party on PYTHONPATH.
This uses no credentials and uploads nothing.
"""
import json
import sys
import tempfile
import zipfile
from googlecloudsdk.command_lib.functions import source_util

with tempfile.TemporaryDirectory(prefix="surisuri-function-archive-") as directory:
    archive = source_util.CreateSourcesZipFile(directory, sys.argv[1])
    with zipfile.ZipFile(archive) as bundle:
        files = set(bundle.namelist())
        expected = {"package.json", "package-lock.json", "index.cjs"}
        assert files == expected, f"INVALID_FUNCTION_SOURCE_ARCHIVE: {sorted(files)}"
        manifest = json.loads(bundle.read("package.json"))
        assert manifest["main"] in files, "MISSING_FUNCTION_ENTRY_POINT"
        assert "@google-cloud/functions-framework" in manifest["dependencies"]
        print(json.dumps({"status": "pass", "files": sorted(files)}))
