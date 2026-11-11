#!/usr/bin/env python3
"""Exercise actual installer code with loader mocks; no console or game dump needed.

This covers startup ordering and rejection behavior, not Wii U cache permissions.
The host fixture deliberately does not provide DCInvalidateRange.
"""
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

root = Path(__file__).resolve().parents[1]
source = (root / "plugin/native-fixes.c").read_text()
source = "\n".join(line for line in source.splitlines()
                   if not line.startswith("#include") or line == '#include "native-fixes.h"')
with TemporaryDirectory(prefix="wsu-native-test-") as directory:
    work = Path(directory)
    (work / "native-body.c").write_text(source)
    (work / "test.c").write_text((root / "tests/native_runtime.c").read_text())
    table = subprocess.check_output([sys.executable, str(root / "patch_native.py"), "--c-table"])
    (work / "native-fixes.h").write_bytes(table)
    subprocess.run(["cc", "-std=c11", "-Wall", "-Wextra", "-Werror", "-fno-pie", "-no-pie",
                    str(work / "test.c"), "-o", str(work / "test")], check=True)
    subprocess.run([str(work / "test")], check=True)
