"""Read a Sanity CLI archive without extracting untrusted member paths."""
import base64, hashlib, json, pathlib, re, sys, tarfile
with tarfile.open(sys.argv[1], "r:gz") as archive:
    members = {}
    for member in archive:
        parts = pathlib.PurePosixPath(member.name).parts
        if ".." in parts or member.name.startswith("/") or member.issym() or member.islnk():
            raise ValueError("Invalid archive member")
        if member.isfile():
            key = "/".join(parts[1:])
            if key in members or member.size > 32 * 1024 * 1024:
                raise ValueError("Invalid archive size or duplicate member")
            members[key] = member
    for line in archive.extractfile(members["data.ndjson"]):
        if line.strip():
            print(json.dumps({"type": "document", "value": json.loads(line)}))
    for name, member in members.items():
        if name.startswith(("images/", "files/")):
            data = archive.extractfile(member).read()
            sha = hashlib.sha1(data).hexdigest()
            if not re.match(sha + r"[-.]", pathlib.PurePosixPath(name).name):
                raise ValueError("Asset checksum mismatch")
            print(json.dumps({"type":"asset","name":name,"sha256":hashlib.sha256(data).hexdigest(),"bytes":base64.b64encode(data).decode()}))
        elif name == "assets.json":
            print(json.dumps({"type":"metadata","value":json.load(archive.extractfile(member))}))
