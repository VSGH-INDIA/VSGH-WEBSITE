"""Build a synthetic Sanity archive for CI, with an explicitly fictional profile."""
import hashlib, io, json, pathlib, tarfile, sys
data = pathlib.Path("public/images/network-hero.webp").read_bytes()
name = "images/" + hashlib.sha1(data).hexdigest() + "-illustration.webp"
profile = {"_type":"partnerCompany","_id":"partner.fixture","_rev":"fixture-1","lifecycle":"published","displayOnGlobalProgrammes":True,"companyName":"Example Test Company","slug":{"current":"example-test"},"overview":"Synthetic partner used only in isolated browser tests.","services":["Fixture service"],"locations":[{"label":"Test location","address":"Example test location"}],"contact":{"email":"contact@example.invalid"},"website":"https://example.invalid/","logo":{"_sanityAsset":"image@file://./"+name,"alt":"Illustrative fixture logo","approvalStatus":"approved","visibility":"public"}}
with tarfile.open(sys.argv[1],"x:gz") as t:
    for key, content in [("data.ndjson",json.dumps(profile).encode()),(name,data)]:
        header=tarfile.TarInfo("fixture/"+key)
        header.size=len(content)
        t.addfile(header,io.BytesIO(content))
