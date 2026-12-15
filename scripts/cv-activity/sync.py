"""Append new CV requests to a private, one-line-per-request log."""

import base64
import fcntl
import os
import re
from collections import Counter
from http.client import HTTPSConnection
from pathlib import Path
from xml.etree import ElementTree


def activity_lines():
    password = (Path.home() / ".config/dbf-cv-activity/password.txt").read_bytes().strip()
    auth = base64.b64encode(b"dbf:" + password).decode()
    connection = HTTPSConnection("cv-downloads.relay-8f9602a0.workers.dev", timeout=30)
    path = "/activity"
    while True:
        connection.request("GET", path, headers={"Authorization": "Basic " + auth})
        response = connection.getresponse()
        if response.status != 200:
            raise RuntimeError(f"CV log returned HTTP {response.status}")
        html = response.read().decode()
        table = ElementTree.fromstring(html[html.index("<tbody>"):html.index("</tbody>") + 8])
        for row in table:
            if len(row) == 1 and row[0].get("colspan") == "4":
                continue
            if len(row) != 4:
                raise ValueError("Unexpected CV dashboard columns")
            yield " | ".join(" ".join(cell.text.split()) for cell in row) + "\n"
        older = re.search(r'href="(\?cursor=[^"]+)"', html)
        if not older:
            return
        path = "/activity" + older.group(1)


if __name__ == "__main__":
    os.umask(0o077)
    incoming = Counter(reversed(list(activity_lines())))
    with (Path.home() / "CV-downloads.log").open("a+", encoding="utf-8") as log:
        fcntl.flock(log, fcntl.LOCK_EX)
        log.seek(0)
        # Two distinct requests can have identical details within the same minute.
        new = incoming - Counter(log)
        log.writelines(new.elements())
    print(f"Added {sum(new.values())} CV requests.")
